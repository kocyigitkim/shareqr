import { Buffer } from 'buffer';
import {
  parseCancel,
  parseChunkAck,
  parseFileDone,
  parseFileFail,
  parseFileOk,
  parseHello,
  parseHelloAck,
  parseOffer,
  parseOfferAck,
} from '../src/protocol/messages';
import { ProtocolError } from '../src/protocol/types';

function jbuf(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value), 'utf8');
}

describe('shared payload validation', () => {
  it('rejects a non-JSON payload', () => {
    expect(() => parseHello(Buffer.from('not json at all', 'utf8'))).toThrow(
      ProtocolError,
    );
  });

  it('rejects a JSON payload that is not an object', () => {
    expect(() => parseCancel(jbuf([1, 2, 3]))).toThrow(ProtocolError);
    expect(() => parseCancel(jbuf('string'))).toThrow(ProtocolError);
    expect(() => parseCancel(jbuf(null))).toThrow(ProtocolError);
  });
});

describe('parseHello', () => {
  const valid = { token: 'a'.repeat(32), name: 'iPhone', protocolVersion: 1 };

  it('accepts a valid HELLO', () => {
    expect(parseHello(jbuf(valid))).toEqual(valid);
  });

  it.each([
    ['missing token', { name: 'x', protocolVersion: 1 }],
    ['empty token', { ...valid, token: '' }],
    ['non-string token', { ...valid, token: 42 }],
    ['missing name', { token: 't', protocolVersion: 1 }],
    ['non-string name', { ...valid, name: 5 }],
    ['missing protocolVersion', { token: 't', name: 'x' }],
    ['string protocolVersion', { ...valid, protocolVersion: '1' }],
    ['non-integer protocolVersion', { ...valid, protocolVersion: 1.5 }],
    ['negative protocolVersion', { ...valid, protocolVersion: -1 }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseHello(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseHelloAck', () => {
  it('accepts minimal and full HELLO_ACK', () => {
    expect(parseHelloAck(jbuf({ ok: true }))).toEqual({ ok: true });
    expect(
      parseHelloAck(jbuf({ ok: false, name: 'Host', error: 'bad token' })),
    ).toEqual({ ok: false, name: 'Host', error: 'bad token' });
  });

  it.each([
    ['missing ok', {}],
    ['non-boolean ok', { ok: 'yes' }],
    ['non-string optional name', { ok: true, name: 7 }],
    ['non-string optional error', { ok: false, error: 7 }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseHelloAck(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseOffer', () => {
  const valid = { fileId: 'f1', name: 'video.mp4', size: 1048576 };

  it('accepts OFFER with and without mime', () => {
    expect(parseOffer(jbuf(valid))).toEqual(valid);
    expect(parseOffer(jbuf({ ...valid, mime: 'video/mp4' }))).toEqual({
      ...valid,
      mime: 'video/mp4',
    });
  });

  it('accepts size 0', () => {
    expect(parseOffer(jbuf({ ...valid, size: 0 })).size).toBe(0);
  });

  it.each([
    ['missing fileId', { name: 'n', size: 1 }],
    ['non-string fileId', { ...valid, fileId: 9 }],
    ['missing name', { fileId: 'f', size: 1 }],
    ['missing size', { fileId: 'f', name: 'n' }],
    ['negative size', { ...valid, size: -1 }],
    ['non-integer size', { ...valid, size: 1.5 }],
    ['string size', { ...valid, size: '10' }],
    ['non-string optional mime', { ...valid, mime: 3 }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseOffer(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseOfferAck', () => {
  const valid = { fileId: 'f1', accept: true, resumeOffset: 0 };

  it('accepts a valid OFFER_ACK', () => {
    expect(parseOfferAck(jbuf(valid))).toEqual(valid);
    expect(
      parseOfferAck(jbuf({ ...valid, resumeOffset: 262144 })).resumeOffset,
    ).toBe(262144);
  });

  it.each([
    ['missing fileId', { accept: true, resumeOffset: 0 }],
    ['missing accept', { fileId: 'f', resumeOffset: 0 }],
    ['non-boolean accept', { ...valid, accept: 'true' }],
    ['missing resumeOffset', { fileId: 'f', accept: true }],
    ['negative resumeOffset', { ...valid, resumeOffset: -5 }],
    ['non-integer resumeOffset', { ...valid, resumeOffset: 0.5 }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseOfferAck(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseChunkAck', () => {
  const valid = { fileId: 'f1', receivedBytes: 512 };

  it('accepts a valid CHUNK_ACK', () => {
    expect(parseChunkAck(jbuf(valid))).toEqual(valid);
  });

  it.each([
    ['missing fileId', { receivedBytes: 1 }],
    ['missing receivedBytes', { fileId: 'f' }],
    ['negative receivedBytes', { ...valid, receivedBytes: -1 }],
    ['string receivedBytes', { ...valid, receivedBytes: '512' }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseChunkAck(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseFileDone', () => {
  const valid = { fileId: 'f1', size: 100, tailCrc: 0xdeadbeef, tailFrom: 0 };

  it('accepts a valid FILE_DONE', () => {
    expect(parseFileDone(jbuf(valid))).toEqual(valid);
  });

  it.each([
    ['missing fileId', { size: 100, tailCrc: 0, tailFrom: 0 }],
    ['missing size', { fileId: 'f', tailCrc: 0, tailFrom: 0 }],
    ['missing tailCrc', { fileId: 'f', size: 100, tailFrom: 0 }],
    ['missing tailFrom', { fileId: 'f', size: 100, tailCrc: 0 }],
    ['negative size', { ...valid, size: -100 }],
    ['non-integer size', { ...valid, size: 99.9 }],
    ['negative tailCrc', { ...valid, tailCrc: -1 }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseFileDone(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseFileOk', () => {
  it('accepts a valid FILE_OK', () => {
    expect(parseFileOk(jbuf({ fileId: 'f1' }))).toEqual({ fileId: 'f1' });
  });

  it.each([
    ['missing fileId', {}],
    ['non-string fileId', { fileId: 1 }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseFileOk(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseFileFail', () => {
  const valid = { fileId: 'f1', error: 'disk full' };

  it('accepts a valid FILE_FAIL', () => {
    expect(parseFileFail(jbuf(valid))).toEqual(valid);
  });

  it.each([
    ['missing fileId', { error: 'e' }],
    ['missing error', { fileId: 'f' }],
    ['non-string error', { ...valid, error: 500 }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseFileFail(jbuf(payload))).toThrow(ProtocolError);
  });
});

describe('parseCancel', () => {
  it('accepts a valid CANCEL', () => {
    expect(parseCancel(jbuf({ fileId: 'f1' }))).toEqual({ fileId: 'f1' });
  });

  it.each([
    ['missing fileId', {}],
    ['non-string fileId', { fileId: false }],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseCancel(jbuf(payload))).toThrow(ProtocolError);
  });
});
