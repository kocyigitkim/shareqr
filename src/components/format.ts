/**
 * Human-readable formatting helpers for byte counts and transfer speeds.
 */

const BYTES_PER_UNIT = 1024;
const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  let value = bytes;
  let unitIndex = 0;
  while (value >= BYTES_PER_UNIT && unitIndex < UNITS.length - 1) {
    value /= BYTES_PER_UNIT;
    unitIndex += 1;
  }
  const unit = UNITS[unitIndex] ?? 'GB';
  return unitIndex === 0
    ? `${Math.round(value)} ${unit}`
    : `${value.toFixed(1)} ${unit}`;
}

/** Bytes-per-second → 'X.X MB/s'. */
export function formatSpeed(bps: number): string {
  const safeBps = Number.isFinite(bps) && bps > 0 ? bps : 0;
  const mbPerSec = safeBps / (BYTES_PER_UNIT * BYTES_PER_UNIT);
  return `${mbPerSec.toFixed(1)} MB/s`;
}
