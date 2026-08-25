/**
 * Runtime parse+validate for every JSON message payload.
 * Each parse* takes the raw UTF-8 payload Buffer and returns the typed
 * message, or throws ProtocolError with a descriptive message.
 */

import type { Buffer } from 'buffer';
import { ProtocolError } from './types';
import type {
  CancelMessage,
  ChunkAckMessage,
  DiscoverAckMessage,
  FileDoneMessage,
  FileFailMessage,
  FileOkMessage,
  HelloAckMessage,
  HelloMessage,
  OfferAckMessage,
  OfferMessage,
} from './types';

type JsonObject = Record<string, unknown>;

function parseJsonObject(payload: Buffer, msgName: string): JsonObject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload.toString('utf8'));
  } catch {
    throw new ProtocolError(`${msgName}: payload is not valid JSON`);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ProtocolError(`${msgName}: payload must be a JSON object`);
  }
  return parsed as JsonObject;
}

function requireString(obj: JsonObject, key: string, msgName: string): string {
  const value = obj[key];
  if (typeof value !== 'string') {
    throw new ProtocolError(`${msgName}: "${key}" must be a string`);
  }
  return value;
}

function requireNonEmptyString(
  obj: JsonObject,
  key: string,
  msgName: string,
): string {
  const value = requireString(obj, key, msgName);
  if (value.length === 0) {
    throw new ProtocolError(`${msgName}: "${key}" must be a non-empty string`);
  }
  return value;
}

function requireBoolean(obj: JsonObject, key: string, msgName: string): boolean {
  const value = obj[key];
  if (typeof value !== 'boolean') {
    throw new ProtocolError(`${msgName}: "${key}" must be a boolean`);
  }
  return value;
}

function requireNonNegativeInteger(
  obj: JsonObject,
  key: string,
  msgName: string,
): number {
  const value = obj[key];
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < 0
  ) {
    throw new ProtocolError(
      `${msgName}: "${key}" must be a non-negative integer`,
    );
  }
  return value;
}

export function parseHello(p: Buffer): HelloMessage {
  const obj = parseJsonObject(p, 'HELLO');
  return {
    token: requireNonEmptyString(obj, 'token', 'HELLO'),
    name: requireString(obj, 'name', 'HELLO'),
    protocolVersion: requireNonNegativeInteger(obj, 'protocolVersion', 'HELLO'),
  };
}

export function parseHelloAck(p: Buffer): HelloAckMessage {
  const obj = parseJsonObject(p, 'HELLO_ACK');
  const msg: HelloAckMessage = {
    ok: requireBoolean(obj, 'ok', 'HELLO_ACK'),
  };
  if (obj.name !== undefined) {
    msg.name = requireString(obj, 'name', 'HELLO_ACK');
  }
  if (obj.error !== undefined) {
    msg.error = requireString(obj, 'error', 'HELLO_ACK');
  }
  return msg;
}

export function parseOffer(p: Buffer): OfferMessage {
  const obj = parseJsonObject(p, 'OFFER');
  const msg: OfferMessage = {
    fileId: requireString(obj, 'fileId', 'OFFER'),
    name: requireString(obj, 'name', 'OFFER'),
    size: requireNonNegativeInteger(obj, 'size', 'OFFER'),
  };
  if (obj.mime !== undefined) {
    msg.mime = requireString(obj, 'mime', 'OFFER');
  }
  return msg;
}

export function parseOfferAck(p: Buffer): OfferAckMessage {
  const obj = parseJsonObject(p, 'OFFER_ACK');
  return {
    fileId: requireString(obj, 'fileId', 'OFFER_ACK'),
    accept: requireBoolean(obj, 'accept', 'OFFER_ACK'),
    resumeOffset: requireNonNegativeInteger(obj, 'resumeOffset', 'OFFER_ACK'),
  };
}

export function parseChunkAck(p: Buffer): ChunkAckMessage {
  const obj = parseJsonObject(p, 'CHUNK_ACK');
  return {
    fileId: requireString(obj, 'fileId', 'CHUNK_ACK'),
    receivedBytes: requireNonNegativeInteger(obj, 'receivedBytes', 'CHUNK_ACK'),
  };
}

export function parseFileDone(p: Buffer): FileDoneMessage {
  const obj = parseJsonObject(p, 'FILE_DONE');
  return {
    fileId: requireString(obj, 'fileId', 'FILE_DONE'),
    size: requireNonNegativeInteger(obj, 'size', 'FILE_DONE'),
    tailCrc: requireNonNegativeInteger(obj, 'tailCrc', 'FILE_DONE'),
    tailFrom: requireNonNegativeInteger(obj, 'tailFrom', 'FILE_DONE'),
  };
}

export function parseFileOk(p: Buffer): FileOkMessage {
  const obj = parseJsonObject(p, 'FILE_OK');
  return {
    fileId: requireString(obj, 'fileId', 'FILE_OK'),
  };
}

export function parseFileFail(p: Buffer): FileFailMessage {
  const obj = parseJsonObject(p, 'FILE_FAIL');
  return {
    fileId: requireString(obj, 'fileId', 'FILE_FAIL'),
    error: requireString(obj, 'error', 'FILE_FAIL'),
  };
}

export function parseCancel(p: Buffer): CancelMessage {
  const obj = parseJsonObject(p, 'CANCEL');
  return {
    fileId: requireString(obj, 'fileId', 'CANCEL'),
  };
}

export function parseDiscoverAck(p: Buffer): DiscoverAckMessage {
  const obj = parseJsonObject(p, 'DISCOVER_ACK');
  return {
    name: requireNonEmptyString(obj, 'name', 'DISCOVER_ACK'),
    port: requireNonNegativeInteger(obj, 'port', 'DISCOVER_ACK'),
  };
}
