/**
 * Wire framing: [4-byte BE uint32 payloadLength][1-byte type][payload].
 * Also implements the CHUNK payload sub-format:
 * [4-byte BE uint32 metaLen][meta JSON {fileId, offset}][raw bytes].
 */

import { Buffer } from 'buffer';
import {
  CHUNK_META_LENGTH_FIELD,
  FRAME_HEADER_LENGTH,
  FRAME_TYPE_LENGTH,
  FrameType,
  MAX_FRAME_SIZE,
} from '../constants';
import { FramingError } from './types';
import type { ChunkMeta, Frame } from './types';

const VALID_FRAME_TYPES: ReadonlySet<number> = new Set<number>(
  Object.values(FrameType),
);

function isFrameType(byte: number): byte is FrameType {
  return VALID_FRAME_TYPES.has(byte);
}

export function encodeFrame(type: FrameType, payload: Buffer): Buffer {
  if (payload.length > MAX_FRAME_SIZE) {
    throw new FramingError(
      `frame payload length ${payload.length} exceeds MAX_FRAME_SIZE ${MAX_FRAME_SIZE}`,
    );
  }
  const frame = Buffer.alloc(
    FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH + payload.length,
  );
  frame.writeUInt32BE(payload.length, 0);
  frame.writeUInt8(type, FRAME_HEADER_LENGTH);
  payload.copy(frame, FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH);
  return frame;
}

export function encodeJsonFrame(type: FrameType, obj: object): Buffer {
  return encodeFrame(type, Buffer.from(JSON.stringify(obj), 'utf8'));
}

export function encodeChunkFrame(meta: ChunkMeta, data: Buffer): Buffer {
  const metaJson = Buffer.from(JSON.stringify(meta), 'utf8');
  const payload = Buffer.alloc(
    CHUNK_META_LENGTH_FIELD + metaJson.length + data.length,
  );
  payload.writeUInt32BE(metaJson.length, 0);
  metaJson.copy(payload, CHUNK_META_LENGTH_FIELD);
  data.copy(payload, CHUNK_META_LENGTH_FIELD + metaJson.length);
  return encodeFrame(FrameType.CHUNK, payload);
}

export function decodeChunkPayload(payload: Buffer): {
  meta: ChunkMeta;
  data: Buffer;
} {
  if (payload.length < CHUNK_META_LENGTH_FIELD) {
    throw new FramingError(
      `CHUNK payload too short for metaLen field: ${payload.length} bytes`,
    );
  }
  const metaLen = payload.readUInt32BE(0);
  if (metaLen > payload.length - CHUNK_META_LENGTH_FIELD) {
    throw new FramingError(
      `CHUNK metaLen ${metaLen} exceeds payload bounds (${payload.length} bytes total)`,
    );
  }
  const metaEnd = CHUNK_META_LENGTH_FIELD + metaLen;
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload.toString('utf8', CHUNK_META_LENGTH_FIELD, metaEnd));
  } catch {
    throw new FramingError('CHUNK meta is not valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new FramingError('CHUNK meta must be a JSON object');
  }
  const { fileId, offset } = parsed as { fileId?: unknown; offset?: unknown };
  if (typeof fileId !== 'string') {
    throw new FramingError('CHUNK meta "fileId" must be a string');
  }
  if (
    typeof offset !== 'number' ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    throw new FramingError('CHUNK meta "offset" must be a non-negative integer');
  }
  // Note: the 'buffer' package's slice() is a zero-copy view (Node Buffer semantics).
  return { meta: { fileId, offset }, data: payload.slice(metaEnd) };
}

/**
 * Incremental frame parser. Feed it raw TCP segments in arrival order;
 * it returns every complete frame and buffers any trailing partial frame.
 * Throws FramingError on an oversize declared payload or unknown type byte —
 * the caller must destroy the connection (parser state is then undefined).
 */
export class FrameParser {
  private buffer: Buffer = Buffer.alloc(0);

  push(data: Buffer): Frame[] {
    this.buffer =
      this.buffer.length === 0 ? data : Buffer.concat([this.buffer, data]);
    const frames: Frame[] = [];
    for (;;) {
      if (this.buffer.length < FRAME_HEADER_LENGTH) {
        break;
      }
      const payloadLength = this.buffer.readUInt32BE(0);
      if (payloadLength > MAX_FRAME_SIZE) {
        throw new FramingError(
          `declared payload length ${payloadLength} exceeds MAX_FRAME_SIZE ${MAX_FRAME_SIZE}`,
        );
      }
      if (this.buffer.length < FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH) {
        break;
      }
      const typeByte = this.buffer.readUInt8(FRAME_HEADER_LENGTH);
      if (!isFrameType(typeByte)) {
        throw new FramingError(
          `unknown frame type byte 0x${typeByte.toString(16)}`,
        );
      }
      const frameLength =
        FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH + payloadLength;
      if (this.buffer.length < frameLength) {
        break;
      }
      // Copy the payload so completed frames do not pin the receive buffer.
      const payload = Buffer.from(
        this.buffer.slice(FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH, frameLength),
      );
      frames.push({ type: typeByte, payload });
      this.buffer = this.buffer.slice(frameLength);
    }
    return frames;
  }
}
