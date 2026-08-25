/**
 * Incremental CRC32 (IEEE 802.3, reflected, poly 0xEDB88420) — used to verify
 * a received file's integrity end-to-end. The sender folds every byte it puts
 * on the wire into a Crc32; the receiver folds every byte it appends; the two
 * digests are compared in FILE_DONE. Table-based so a multi-GB transfer costs
 * a single table lookup per byte.
 */

import type { Buffer } from 'buffer';

const CRC32_POLYNOMIAL = 0xedb88320;
const TABLE_SIZE = 256;
const BYTE_MASK = 0xff;
const INITIAL_CRC = 0xffffffff;

/** Precomputed byte-wise remainder table (built once at module load). */
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(TABLE_SIZE);
  for (let n = 0; n < TABLE_SIZE; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? CRC32_POLYNOMIAL ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export class Crc32 {
  private crc = INITIAL_CRC;

  /** Folds a buffer of bytes into the running checksum. */
  update(buf: Buffer): void {
    let crc = this.crc;
    for (let i = 0; i < buf.length; i += 1) {
      crc = CRC_TABLE[(crc ^ buf[i]) & BYTE_MASK] ^ (crc >>> 8);
    }
    this.crc = crc >>> 0;
  }

  /** Final CRC32 as an unsigned 32-bit integer. */
  digest(): number {
    return (this.crc ^ INITIAL_CRC) >>> 0;
  }
}
