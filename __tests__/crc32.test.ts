import { Buffer } from 'buffer';
import { Crc32 } from '../src/services/crc32';

function crc(input: string | Buffer): number {
  const meter = new Crc32();
  meter.update(typeof input === 'string' ? Buffer.from(input, 'utf8') : input);
  return meter.digest();
}

describe('Crc32', () => {
  it('matches known IEEE CRC32 vectors', () => {
    // Standard reference values for the reflected IEEE polynomial.
    expect(crc('')).toBe(0x00000000);
    expect(crc('123456789')).toBe(0xcbf43926);
    expect(crc('The quick brown fox jumps over the lazy dog')).toBe(0x414fa339);
  });

  it('is order-independent when chunked (streaming === one-shot)', () => {
    const whole = Buffer.from('the quick brown fox', 'utf8');
    const oneShot = crc(whole);

    const streamed = new Crc32();
    streamed.update(Buffer.from(whole.subarray(0, 4)));
    streamed.update(Buffer.from(whole.subarray(4, 11)));
    streamed.update(Buffer.from(whole.subarray(11)));
    expect(streamed.digest()).toBe(oneShot);
  });

  it('handles empty updates', () => {
    const meter = new Crc32();
    meter.update(Buffer.alloc(0));
    meter.update(Buffer.from('abc', 'utf8'));
    meter.update(Buffer.alloc(0));
    expect(meter.digest()).toBe(crc('abc'));
  });

  it('produces an unsigned 32-bit result for high-bit data', () => {
    const value = crc(Buffer.from([0xff, 0xff, 0xff, 0xff]));
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(0xffffffff);
    expect(Number.isInteger(value)).toBe(true);
  });

  it('detects a single-bit difference', () => {
    expect(crc('payload-a')).not.toBe(crc('payload-b'));
  });
});
