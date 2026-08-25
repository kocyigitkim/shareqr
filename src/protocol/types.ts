import type { Buffer } from 'buffer';
import type { FrameType } from '../constants';

/** A fully decoded wire frame. */
export interface Frame {
  type: FrameType;
  payload: Buffer;
}

/** Meta header carried inside a CHUNK frame, before the raw bytes. */
export interface ChunkMeta {
  fileId: string;
  offset: number;
}

// ---------------------------------------------------------------------------
// JSON message payloads
// ---------------------------------------------------------------------------

export interface HelloMessage {
  token: string;
  name: string;
  protocolVersion: number;
}

export interface HelloAckMessage {
  ok: boolean;
  name?: string;
  error?: string;
}

export interface OfferMessage {
  fileId: string;
  name: string;
  size: number;
  mime?: string;
}

export interface OfferAckMessage {
  fileId: string;
  accept: boolean;
  resumeOffset: number;
}

export interface ChunkAckMessage {
  fileId: string;
  receivedBytes: number;
}

export interface FileDoneMessage {
  fileId: string;
  size: number;
  /** CRC32 of the bytes sent this session (from tailFrom to EOF). */
  tailCrc: number;
  /** Absolute offset the CRC covers from — the resumeOffset the sender used. */
  tailFrom: number;
}

export interface FileOkMessage {
  fileId: string;
}

export interface FileFailMessage {
  fileId: string;
  error: string;
}

export interface CancelMessage {
  fileId: string;
}

/** Sent by a subnet scanner; payload is an empty JSON object. */
export type DiscoverMessage = Record<string, never>;

/** Response from a hosting ShareQR device. */
export interface DiscoverAckMessage {
  name: string;
  port: number;
}

// ---------------------------------------------------------------------------
// Pairing / session types
// ---------------------------------------------------------------------------

/** JSON-serialized into the QR code. */
export interface QrPayload {
  v: number;
  ip: string;
  port: number;
  token: string;
  name: string;
}

export interface HostInfo {
  ip: string;
  port: number;
  token: string;
  name: string;
  /** Epoch ms after which the token rejects new pairings (TOKEN_TTL_MS). */
  expiresAt: number;
}

/** A file chosen by the user for sending. */
export interface PickedFile {
  /** Local URI/path readable by react-native-fs. */
  uri: string;
  name: string;
  size: number;
  mime?: string;
}

// ---------------------------------------------------------------------------
// Transfer state (store-facing)
// ---------------------------------------------------------------------------

export type TransferDirection = 'send' | 'receive';

export type TransferStatus =
  | 'pending'
  | 'active'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface TransferState {
  fileId: string;
  name: string;
  size: number;
  direction: TransferDirection;
  status: TransferStatus;
  bytesTransferred: number;
  /** Bytes per second over the sliding speed window. */
  bps: number;
  error?: string;
  /** Absolute path of the finalized file (receive direction, completed only). */
  savedPath?: string;
  startedAt: number;
}

export interface ReceivedFileInfo {
  name: string;
  path: string;
  size: number;
  receivedAt: number;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class FramingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FramingError';
  }
}

export class ProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProtocolError';
  }
}
