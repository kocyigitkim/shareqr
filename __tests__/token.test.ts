import { TOKEN_BYTE_LENGTH } from '../src/constants';
import {
  generateFileId,
  generateToken,
  safeEqual,
} from '../src/services/token';

describe('generateToken', () => {
  it('returns lowercase hex of TOKEN_BYTE_LENGTH * 2 chars', () => {
    const token = generateToken();
    expect(token).toHaveLength(TOKEN_BYTE_LENGTH * 2);
    expect(token).toMatch(/^[0-9a-f]+$/);
  });

  it('returns unique values across calls', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateToken()));
    expect(tokens.size).toBe(100);
  });
});

describe('generateFileId', () => {
  it('is deterministic for the same name/size', () => {
    expect(generateFileId('photo.jpg', 1234)).toBe(
      generateFileId('photo.jpg', 1234),
    );
  });

  it('returns 8 lowercase hex chars', () => {
    expect(generateFileId('photo.jpg', 1234)).toMatch(/^[0-9a-f]{8}$/);
  });

  it('differs when name or size differs', () => {
    expect(generateFileId('photo.jpg', 1234)).not.toBe(
      generateFileId('photo.jpg', 1235),
    );
    expect(generateFileId('a.jpg', 1234)).not.toBe(
      generateFileId('b.jpg', 1234),
    );
  });

  it('matches known FNV-1a 32-bit values (must never change: cross-session resume depends on it)', () => {
    // Independently computed with a reference FNV-1a implementation
    // (validated against canonical vectors '' -> 811c9dc5, 'a' -> e40c292c).
    expect(generateFileId('photo.jpg', 1234)).toBe('cfd0c658');
    expect(generateFileId('video.mp4', 1073741824)).toBe('1a49d86a');
  });
});

describe('safeEqual', () => {
  it('returns true for equal strings', () => {
    expect(safeEqual('abc123', 'abc123')).toBe(true);
    expect(safeEqual('', '')).toBe(true);
  });

  it('returns false for same-length different strings', () => {
    expect(safeEqual('abc123', 'abc124')).toBe(false);
    expect(safeEqual('xbc123', 'abc123')).toBe(false);
  });

  it('returns false for different-length strings', () => {
    expect(safeEqual('abc', 'abc1')).toBe(false);
    expect(safeEqual('abc1', 'abc')).toBe(false);
    expect(safeEqual('', 'a')).toBe(false);
  });
});
