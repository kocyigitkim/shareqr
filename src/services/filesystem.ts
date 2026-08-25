/**
 * Filesystem layer — the ONLY module allowed to import
 * @dr.pogodin/react-native-fs.
 *
 * Receiver-side layout:
 *   ${DocumentDirectoryPath}/shareqr/partial/<fileId>.part  — in-flight files
 *   ${DocumentDirectoryPath}/shareqr/received/<uniqueName>  — completed files
 */

import { Buffer } from 'buffer';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { APP_DIR_NAME, PARTIAL_DIR_NAME, RECEIVED_DIR_NAME } from '../constants';
import type { ReceivedFileInfo } from '../protocol/types';

const APP_DIR = `${RNFS.DocumentDirectoryPath}/${APP_DIR_NAME}`;
const PARTIAL_DIR = `${APP_DIR}/${PARTIAL_DIR_NAME}`;
const RECEIVED_DIR = `${APP_DIR}/${RECEIVED_DIR_NAME}`;

const PARTIAL_EXTENSION = '.part';
const FILE_URI_PREFIX = 'file://';

/** react-native-fs wants plain paths; picker URIs may carry `file://`. */
function stripFileUriPrefix(path: string): string {
  return path.startsWith(FILE_URI_PREFIX)
    ? path.slice(FILE_URI_PREFIX.length)
    : path;
}

/** Creates the partial/ and received/ dirs (mkdir creates intermediates, idempotent). */
export async function ensureDirs(): Promise<void> {
  await RNFS.mkdir(PARTIAL_DIR);
  await RNFS.mkdir(RECEIVED_DIR);
}

/** Absolute path of the in-flight `.part` file for a fileId. */
export function partialPathFor(fileId: string): string {
  return `${PARTIAL_DIR}/${fileId}${PARTIAL_EXTENSION}`;
}

/** Size of the `.part` file in bytes; 0 if it does not exist. */
export async function getPartialSize(fileId: string): Promise<number> {
  const path = partialPathFor(fileId);
  if (!(await RNFS.exists(path))) {
    return 0;
  }
  const stats = await RNFS.stat(path);
  return stats.size;
}

/** Appends raw bytes to `path` (base64-bridged over the native boundary). */
export async function appendChunk(path: string, data: Buffer): Promise<void> {
  await RNFS.appendFile(path, data.toString('base64'), 'base64');
}

/** Reads `length` bytes at `offset` from a plain path or file:// URI. */
export async function readChunk(
  path: string,
  offset: number,
  length: number,
): Promise<Buffer> {
  const b64 = await RNFS.read(stripFileUriPrefix(path), length, offset, 'base64');
  return Buffer.from(b64, 'base64');
}

function splitFileName(name: string): { base: string; ext: string } {
  const dotIndex = name.lastIndexOf('.');
  // dotIndex <= 0 covers extension-less names and dotfiles like ".nomedia".
  if (dotIndex <= 0) {
    return { base: name, ext: '' };
  }
  return { base: name.slice(0, dotIndex), ext: name.slice(dotIndex) };
}

/** First non-existing path in received/ for `name`, `name (1)`, `name (2)`, ... */
async function uniqueReceivedPath(desiredName: string): Promise<string> {
  const { base, ext } = splitFileName(desiredName);
  let candidate = desiredName;
  let counter = 1;
  while (await RNFS.exists(`${RECEIVED_DIR}/${candidate}`)) {
    candidate = `${base} (${counter})${ext}`;
    counter += 1;
  }
  return `${RECEIVED_DIR}/${candidate}`;
}

/**
 * Moves `<fileId>.part` into the received dir under a unique variant of
 * `desiredName` and returns the final absolute path.
 */
export async function finalizePartial(
  fileId: string,
  desiredName: string,
): Promise<string> {
  await ensureDirs();
  // The name comes from the peer's OFFER — flatten any path separators so it
  // cannot escape the received dir.
  const safeName = desiredName.replace(/[/\\]/g, '_') || fileId;
  const finalPath = await uniqueReceivedPath(safeName);
  await RNFS.moveFile(partialPathFor(fileId), finalPath);
  return finalPath;
}

/** Deletes the `.part` file if present; no-op when missing. */
export async function deletePartial(fileId: string): Promise<void> {
  const path = partialPathFor(fileId);
  if (await RNFS.exists(path)) {
    await RNFS.unlink(path);
  }
}

/** Completed files in received/, newest first. Empty list if dir is missing. */
export async function listReceivedFiles(): Promise<ReceivedFileInfo[]> {
  if (!(await RNFS.exists(RECEIVED_DIR))) {
    return [];
  }
  const entries = await RNFS.readDir(RECEIVED_DIR);
  return entries
    .filter(entry => entry.isFile())
    .map(entry => ({
      name: entry.name,
      path: entry.path,
      size: entry.size,
      receivedAt: entry.mtime ? entry.mtime.getTime() : 0,
    }))
    .sort((a, b) => b.receivedAt - a.receivedAt);
}
