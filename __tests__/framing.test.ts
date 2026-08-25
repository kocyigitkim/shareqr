import { Buffer } from 'buffer';
import {
  CHUNK_META_LENGTH_FIELD,
  FRAME_HEADER_LENGTH,
  FRAME_TYPE_LENGTH,
  FrameType,
  MAX_FRAME_SIZE,
} from '../src/constants';
import {
  FrameParser,
  decodeChunkPayload,
  encodeChunkFrame,
  encodeFrame,
  encodeJsonFrame,
} from '../src/protocol/framing';
import { FramingError } from '../src/protocol/types';
import type { Frame } from '../src/protocol/types';

/** Builds a raw CHUNK payload with an arbitrary (possibly invalid) meta object. */
function rawChunkPayload(meta: unknown, data: Buffer): Buffer {
  const metaJson = Buffer.from(JSON.stringify(meta), 'utf8');
  const payload = Buffer.alloc(
    CHUNK_META_LENGTH_FIELD + metaJson.length + data.length,
  );
  payload.writeUInt32BE(metaJson.length, 0);
  metaJson.copy(payload, CHUNK_META_LENGTH_FIELD);
  data.copy(payload, CHUNK_META_LENGTH_FIELD + metaJson.length);
  return payload;
}

describe('encodeFrame / FrameParser', () => {
  it('roundtrips a single frame of every type', () => {
    for (const type of Object.values(FrameType)) {
      const payload = Buffer.from(`payload-for-type-${type}`, 'utf8');
      const frames = new FrameParser().push(encodeFrame(type, payload));
      expect(frames).toHaveLength(1);
      expect(frames[0].type).toBe(type);
      expect(frames[0].payload.equals(payload)).toBe(true);
    }
  });

  it('roundtrips an empty payload frame', () => {
    const frames = new FrameParser().push(
      encodeFrame(FrameType.PING, Buffer.alloc(0)),
    );
    expect(frames).toHaveLength(1);
    expect(frames[0].type).toBe(FrameType.PING);
    expect(frames[0].payload.length).toBe(0);
  });

  it('roundtrips a JSON frame via encodeJsonFrame', () => {
    const obj = { fileId: 'abc', accept: true, resumeOffset: 42 };
    const frames = new FrameParser().push(
      encodeJsonFrame(FrameType.OFFER_ACK, obj),
    );
    expect(frames).toHaveLength(1);
    expect(frames[0].type).toBe(FrameType.OFFER_ACK);
    expect(JSON.parse(frames[0].payload.toString('utf8'))).toEqual(obj);
  });

  it('parses a frame fed one byte at a time', () => {
    const frame = encodeJsonFrame(FrameType.OFFER, {
      fileId: 'abc',
      name: 'file.bin',
      size: 10,
    });
    const parser = new FrameParser();
    const collected: Frame[] = [];
    for (let i = 0; i < frame.length; i++) {
      collected.push(...parser.push(frame.slice(i, i + 1)));
      if (i < frame.length - 1) {
        expect(collected).toHaveLength(0);
      }
    }
    expect(collected).toHaveLength(1);
    expect(collected[0].type).toBe(FrameType.OFFER);
    expect(
      collected[0].payload.equals(
        frame.slice(FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH),
      ),
    ).toBe(true);
  });

  it('parses three coalesced frames from a single push', () => {
    const p1 = Buffer.from('one', 'utf8');
    const p3 = Buffer.from('{"fileId":"x"}', 'utf8');
    const combined = Buffer.concat([
      encodeFrame(FrameType.HELLO, p1),
      encodeFrame(FrameType.PONG, Buffer.alloc(0)),
      encodeFrame(FrameType.CANCEL, p3),
    ]);
    const frames = new FrameParser().push(combined);
    expect(frames).toHaveLength(3);
    expect(frames[0].type).toBe(FrameType.HELLO);
    expect(frames[0].payload.equals(p1)).toBe(true);
    expect(frames[1].type).toBe(FrameType.PONG);
    expect(frames[1].payload.length).toBe(0);
    expect(frames[2].type).toBe(FrameType.CANCEL);
    expect(frames[2].payload.equals(p3)).toBe(true);
  });

  it('parses two frames split at an arbitrary boundary across pushes', () => {
    const combined = Buffer.concat([
      encodeFrame(FrameType.FILE_OK, Buffer.from('{"fileId":"a"}', 'utf8')),
      encodeFrame(FrameType.BYE, Buffer.alloc(0)),
    ]);
    const parser = new FrameParser();
    const cut = FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH + 3; // mid-payload of frame 1
    const first = parser.push(combined.slice(0, cut));
    expect(first).toHaveLength(0);
    const rest = parser.push(combined.slice(cut));
    expect(rest).toHaveLength(2);
    expect(rest[0].type).toBe(FrameType.FILE_OK);
    expect(rest[1].type).toBe(FrameType.BYE);
  });

  it('accepts a payload of exactly MAX_FRAME_SIZE', () => {
    const payload = Buffer.alloc(MAX_FRAME_SIZE, 0xab);
    const frames = new FrameParser().push(
      encodeFrame(FrameType.CHUNK, payload),
    );
    expect(frames).toHaveLength(1);
    expect(frames[0].payload.length).toBe(MAX_FRAME_SIZE);
  });

  it('throws FramingError when declared payload length exceeds MAX_FRAME_SIZE', () => {
    const header = Buffer.alloc(FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH);
    header.writeUInt32BE(MAX_FRAME_SIZE + 1, 0);
    header.writeUInt8(FrameType.PING, FRAME_HEADER_LENGTH);
    expect(() => new FrameParser().push(header)).toThrow(FramingError);
  });

  it('throws FramingError on an unknown type byte', () => {
    const header = Buffer.alloc(FRAME_HEADER_LENGTH + FRAME_TYPE_LENGTH);
    header.writeUInt32BE(0, 0);
    header.writeUInt8(0xee, FRAME_HEADER_LENGTH);
    expect(() => new FrameParser().push(header)).toThrow(FramingError);
  });

  it('encodeFrame rejects a payload larger than MAX_FRAME_SIZE', () => {
    const payload = Buffer.alloc(MAX_FRAME_SIZE + 1);
    expect(() => encodeFrame(FrameType.CHUNK, payload)).toThrow(FramingError);
  });
});

describe('encodeChunkFrame / decodeChunkPayload', () => {
  it('roundtrips a chunk with data', () => {
    const meta = { fileId: 'abc123', offset: 262144 };
    const data = Buffer.alloc(1000);
    for (let i = 0; i < data.length; i++) {
      data[i] = i % 251;
    }
    const frames = new FrameParser().push(encodeChunkFrame(meta, data));
    expect(frames).toHaveLength(1);
    expect(frames[0].type).toBe(FrameType.CHUNK);
    const decoded = decodeChunkPayload(frames[0].payload);
    expect(decoded.meta).toEqual(meta);
    expect(decoded.data.equals(data)).toBe(true);
  });

  it('roundtrips a chunk with empty data', () => {
    const meta = { fileId: 'f', offset: 0 };
    const frames = new FrameParser().push(
      encodeChunkFrame(meta, Buffer.alloc(0)),
    );
    const decoded = decodeChunkPayload(frames[0].payload);
    expect(decoded.meta).toEqual(meta);
    expect(decoded.data.length).toBe(0);
  });

  it('throws FramingError when the payload is shorter than the metaLen field', () => {
    expect(() => decodeChunkPayload(Buffer.alloc(CHUNK_META_LENGTH_FIELD - 1))).toThrow(
      FramingError,
    );
  });

  it('throws FramingError when metaLen exceeds the payload bounds', () => {
    const payload = Buffer.alloc(CHUNK_META_LENGTH_FIELD + 10);
    payload.writeUInt32BE(11, 0); // claims 11 meta bytes, only 10 present
    expect(() => decodeChunkPayload(payload)).toThrow(FramingError);
  });

  it('throws FramingError when the meta is not valid JSON', () => {
    const junk = Buffer.from('not-json', 'utf8');
    const payload = Buffer.alloc(CHUNK_META_LENGTH_FIELD + junk.length);
    payload.writeUInt32BE(junk.length, 0);
    junk.copy(payload, CHUNK_META_LENGTH_FIELD);
    expect(() => decodeChunkPayload(payload)).toThrow(FramingError);
  });

  it.each([
    ['missing fileId', { offset: 0 }],
    ['non-string fileId', { fileId: 123, offset: 0 }],
    ['missing offset', { fileId: 'a' }],
    ['negative offset', { fileId: 'a', offset: -1 }],
    ['non-integer offset', { fileId: 'a', offset: 1.5 }],
    ['non-number offset', { fileId: 'a', offset: '0' }],
    ['non-object meta', ['a', 0]],
  ])('throws FramingError on invalid meta shape: %s', (_label, meta) => {
    const payload = rawChunkPayload(meta, Buffer.from('data', 'utf8'));
    expect(() => decodeChunkPayload(payload)).toThrow(FramingError);
  });
});
