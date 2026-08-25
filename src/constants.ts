/**
 * Central configuration. Every size, timeout and port in the app lives here.
 */

export const PROTOCOL_VERSION = 1 as const;

/** Preferred TCP port; fallbacks tried in order if busy. */
export const TCP_PORT = 47775;
export const TCP_FALLBACK_PORTS = [47776, 47777, 47778] as const;

/** Payload size of a single file chunk (256 KiB). */
export const CHUNK_SIZE = 256 * 1024;

/** Hard cap for any single frame payload (1 MiB). Parser destroys the socket beyond this. */
export const MAX_FRAME_SIZE = 1024 * 1024;

/** Max unacknowledged chunks in flight (sender-side flow control window). */
export const SEND_WINDOW = 4;

/** Handshake must complete within this window after TCP connect. */
export const HANDSHAKE_TIMEOUT_MS = 10_000;

/** Idle keepalive ping interval. */
export const PING_INTERVAL_MS = 10_000;

/** No inbound frames for this long → connection considered dead. */
export const IDLE_TIMEOUT_MS = 30_000;

/** Client-side TCP connect timeout. */
export const CONNECT_TIMEOUT_MS = 8_000;

/** Minimum interval between UI progress updates per transfer. */
export const PROGRESS_UPDATE_INTERVAL_MS = 250;

/** Sliding window length used for transfer speed calculation. */
export const SPEED_WINDOW_MS = 3_000;

/** Token: 16 random bytes rendered as 32 hex chars. */
export const TOKEN_BYTE_LENGTH = 16;

/** Pairing QR/token lifetime; expired tokens reject new HELLOs (existing sessions unaffected). */
export const TOKEN_TTL_MS = 120_000;

/** Subdirectories under DocumentDirectoryPath. */
export const APP_DIR_NAME = 'shareqr';
export const PARTIAL_DIR_NAME = 'partial';
export const RECEIVED_DIR_NAME = 'received';

/** QR payload schema version. */
export const QR_VERSION = 1 as const;

export const FrameType = {
  HELLO: 0x01,
  HELLO_ACK: 0x02,
  OFFER: 0x10,
  OFFER_ACK: 0x11,
  CHUNK: 0x20,
  CHUNK_ACK: 0x21,
  FILE_DONE: 0x30,
  FILE_OK: 0x31,
  FILE_FAIL: 0x32,
  CANCEL: 0x40,
  PING: 0x50,
  PONG: 0x51,
  BYE: 0x60,
  /** Lightweight probe sent by a scanner to identify ShareQR hosts. */
  DISCOVER: 0x70,
  /** Response from a hosting device: includes device name + port. */
  DISCOVER_ACK: 0x71,
} as const;

export type FrameType = (typeof FrameType)[keyof typeof FrameType];

export const FRAME_HEADER_LENGTH = 4; // uint32 BE payload length
export const FRAME_TYPE_LENGTH = 1;
export const CHUNK_META_LENGTH_FIELD = 4; // uint32 BE meta JSON length inside CHUNK payload
