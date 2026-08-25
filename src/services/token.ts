/**
 * Token / file-id generation and comparison helpers.
 *
 * `generateToken` relies on the global WebCrypto `getRandomValues`:
 * in the app it is provided by `react-native-get-random-values`
 * (imported in index.js); in jest, Node 22 provides it natively.
 */

import { Buffer } from 'buffer';
import { TOKEN_BYTE_LENGTH } from '../constants';

/**
 * React Native's TS lib set has no DOM types, so `globalThis.crypto` is
 * untyped. This is the minimal shape we need from the runtime polyfill.
 */
interface GlobalWithCrypto {
  crypto: { getRandomValues<T extends ArrayBufferView>(array: T): T };
}

/** FNV-1a 32-bit parameters (fixed by the algorithm, not app config). */
const FNV1A_OFFSET_BASIS = 0x811c9dc5;
const FNV1A_PRIME = 16777619;

/** fileId is the 32-bit hash rendered as 8 zero-padded hex chars. */
const FILE_ID_HEX_LENGTH = 8;

/** TOKEN_BYTE_LENGTH cryptographically random bytes as lowercase hex. */
export function generateToken(): string {
  const bytes = new Uint8Array(TOKEN_BYTE_LENGTH);
  (globalThis as unknown as GlobalWithCrypto).crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString('hex');
}

/**
 * Deterministic file id: FNV-1a 32-bit over the UTF-8 bytes of
 * `${name}:${size}`, as 8 lowercase hex chars. Must stay stable forever —
 * cross-session resume depends on it.
 */
export function generateFileId(name: string, size: number): string {
  const bytes = Buffer.from(`${name}:${size}`, 'utf8');
  let hash = FNV1A_OFFSET_BASIS;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, FNV1A_PRIME) >>> 0;
  }
  return (hash >>> 0).toString(16).padStart(FILE_ID_HEX_LENGTH, '0');
}

/**
 * Constant-time-ish string comparison (length check, then XOR-accumulate
 * over char codes) to avoid trivially timing-leaking token comparison.
 */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
