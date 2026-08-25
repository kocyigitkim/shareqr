/**
 * Unit tests for transfer/FileSender and transfer/FileReceiver.
 *
 * services/filesystem is replaced with an in-memory fake (Map of path→Buffer).
 * Frames emitted through the FrameSink are decoded with the REAL framing
 * module, so the wire format is asserted end-to-end.
 */

import { Buffer } from 'buffer';

import { CHUNK_SIZE, FrameType, SEND_WINDOW } from '../src/constants';
import { decodeChunkPayload, FrameParser } from '../src/protocol/framing';
import type {
  CancelMessage,
  ChunkAckMessage,
  FileDoneMessage,
  FileFailMessage,
  FileOkMessage,
  Frame,
  OfferAckMessage,
  OfferMessage,
  PickedFile,
} from '../src/protocol/types';
import { Crc32 } from '../src/services/crc32';
import * as filesystem from '../src/services/filesystem';
import type { ReceiverEvents } from '../src/transfer/FileReceiver';
import { FileReceiver } from '../src/transfer/FileReceiver';
import type { FrameSink, SenderEvents } from '../src/transfer/FileSender';
import { FileSender } from '../src/transfer/FileSender';

jest.mock('../src/services/filesystem', () => {
  const actual = jest.requireActual<typeof import('buffer')>('buffer');
  const BufferImpl = actual.Buffer;

  const files = new Map<string, Buffer>();
  const partialPathFor = (fileId: string): string =>
    `/fake/partial/${fileId}.part`;

  return {
    __files: files,
    __reset: (): void => {
      files.clear();
    },
    ensureDirs: jest.fn(async (): Promise<void> => {}),
    partialPathFor,
    getPartialSize: jest.fn(
      async (fileId: string): Promise<number> =>
        files.get(partialPathFor(fileId))?.length ?? 0,
    ),
    appendChunk: jest.fn(async (path: string, data: Buffer): Promise<void> => {
      const prev = files.get(path);
      files.set(path, prev ? BufferImpl.concat([prev, data]) : BufferImpl.from(data));
    }),
    readChunk: jest.fn(
      async (path: string, offset: number, length: number): Promise<Buffer> => {
        const file = files.get(path);
        if (!file) {
          throw new Error(`ENOENT: ${path}`);
        }
        return BufferImpl.from(file.subarray(offset, offset + length));
      },
    ),
    finalizePartial: jest.fn(
      async (fileId: string, desiredName: string): Promise<string> => {
        const partialPath = partialPathFor(fileId);
        const data = files.get(partialPath);
        if (data === undefined) {
          throw new Error(`ENOENT: ${partialPath}`);
        }
        files.delete(partialPath);
        const finalPath = `/fake/received/${desiredName}`;
        files.set(finalPath, data);
        return finalPath;
      },
    ),
    deletePartial: jest.fn(async (fileId: string): Promise<void> => {
      files.delete(partialPathFor(fileId));
    }),
    listReceivedFiles: jest.fn(async (): Promise<never[]> => []),
  };
});

const fakeFs = filesystem as typeof filesystem & {
  __files: Map<string, Buffer>;
  __reset(): void;
};

/** Captures frames and decodes them with the real framing module. */
class FakeSink implements FrameSink {
  readonly frames: Frame[] = [];
  private readonly parser = new FrameParser();

  sendFrame(frame: Buffer): void {
    this.frames.push(...this.parser.push(frame));
  }

  byType(type: FrameType): Frame[] {
    return this.frames.filter(f => f.type === type);
  }

  jsonPayloads<T>(type: FrameType): T[] {
    return this.byType(type).map(
      f => JSON.parse(f.payload.toString('utf8')) as T,
    );
  }
}

function makeSenderEvents() {
  return {
    onProgress: jest.fn(),
    onDone: jest.fn(),
    onFailed: jest.fn(),
    onCancelled: jest.fn(),
  } satisfies SenderEvents;
}

function makeReceiverEvents() {
  return {
    onProgress: jest.fn(),
    onCompleted: jest.fn(),
    onFailed: jest.fn(),
    onCancelled: jest.fn(),
  } satisfies ReceiverEvents;
}

function makeContent(size: number): Buffer {
  const buf = Buffer.alloc(size);
  for (let i = 0; i < size; i += 1) {
    buf[i] = i % 0xff;
  }
  return buf;
}

/** subarray() is typed Uint8Array by the buffer package; re-wrap as Buffer. */
function sub(buf: Buffer, start: number, end?: number): Buffer {
  return Buffer.from(buf.subarray(start, end));
}

/** CRC32 over a byte range — mirrors what sender/receiver accumulate. */
function crcOf(buf: Buffer, from = 0, to = buf.length): number {
  const meter = new Crc32();
  meter.update(sub(buf, from, to));
  return meter.digest();
}

/** Drains the sender's async read pump (pure microtask chains, no timers). */
async function flushAsync(): Promise<void> {
  for (let i = 0; i < 32; i += 1) {
    await Promise.resolve();
  }
}

const HALF_CHUNK = CHUNK_SIZE / 2;
const SENDER_PATH = '/local/photo.jpg';
const SENDER_URI = `file://${SENDER_PATH}`;

function makeSender(
  fileId: string,
  size: number,
  content: Buffer,
): { sender: FileSender; sink: FakeSink; events: ReturnType<typeof makeSenderEvents>; file: PickedFile } {
  fakeFs.__files.set(SENDER_PATH, content);
  const sink = new FakeSink();
  const events = makeSenderEvents();
  const file: PickedFile = {
    uri: SENDER_URI,
    name: 'photo.jpg',
    size,
    mime: 'image/jpeg',
  };
  const sender = new FileSender(sink, file, fileId, events);
  return { sender, sink, events, file };
}

beforeEach(() => {
  fakeFs.__reset();
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('FileSender', () => {
  test('full send: OFFER, chunks with correct offsets/sizes within SEND_WINDOW, FILE_DONE', async () => {
    const size = CHUNK_SIZE * 3 + HALF_CHUNK; // 3.5 chunks
    const content = makeContent(size);
    const { sender, sink, events } = makeSender('f-full', size, content);

    sender.start();
    expect(sink.jsonPayloads<OfferMessage>(FrameType.OFFER)).toEqual([
      { fileId: 'f-full', name: 'photo.jpg', size, mime: 'image/jpeg' },
    ]);

    sender.handleOfferAck({ fileId: 'f-full', accept: true, resumeOffset: 0 });
    await flushAsync();

    // file:// prefix stripped before hitting the filesystem
    expect(jest.mocked(filesystem.readChunk)).toHaveBeenCalledWith(
      SENDER_PATH,
      0,
      CHUNK_SIZE,
    );

    const chunkFrames = sink.byType(FrameType.CHUNK);
    expect(chunkFrames).toHaveLength(4);
    expect(chunkFrames.length).toBeLessThanOrEqual(SEND_WINDOW);
    const expectedOffsets = [0, CHUNK_SIZE, CHUNK_SIZE * 2, CHUNK_SIZE * 3];
    const expectedSizes = [CHUNK_SIZE, CHUNK_SIZE, CHUNK_SIZE, HALF_CHUNK];
    chunkFrames.forEach((frame, i) => {
      const { meta, data } = decodeChunkPayload(frame.payload);
      expect(meta).toEqual({ fileId: 'f-full', offset: expectedOffsets[i] });
      expect(data.length).toBe(expectedSizes[i]);
      expect(
        data.equals(
          sub(content, expectedOffsets[i], expectedOffsets[i] + expectedSizes[i]),
        ),
      ).toBe(true);
    });

    expect(sink.jsonPayloads<FileDoneMessage>(FrameType.FILE_DONE)).toEqual([
      { fileId: 'f-full', size, tailCrc: crcOf(content), tailFrom: 0 },
    ]);
    expect(events.onProgress).toHaveBeenCalled();

    sender.handleFileOk({ fileId: 'f-full' });
    expect(events.onDone).toHaveBeenCalledWith('f-full');
    expect(events.onFailed).not.toHaveBeenCalled();
    expect(events.onCancelled).not.toHaveBeenCalled();
  });

  test('window: never more than SEND_WINDOW un-acked chunks in flight', async () => {
    const chunkCount = SEND_WINDOW + 2;
    const size = CHUNK_SIZE * chunkCount;
    const content = makeContent(size);
    const { sender, sink } = makeSender('f-win', size, content);

    sender.start();
    sender.handleOfferAck({ fileId: 'f-win', accept: true, resumeOffset: 0 });
    await flushAsync();

    // Window full: pump must stop with no acks received yet.
    expect(sink.byType(FrameType.CHUNK)).toHaveLength(SEND_WINDOW);
    expect(sink.byType(FrameType.FILE_DONE)).toHaveLength(0);

    sender.handleChunkAck({ fileId: 'f-win', receivedBytes: CHUNK_SIZE });
    await flushAsync();
    expect(sink.byType(FrameType.CHUNK)).toHaveLength(SEND_WINDOW + 1);
    expect(sink.byType(FrameType.FILE_DONE)).toHaveLength(0);

    sender.handleChunkAck({ fileId: 'f-win', receivedBytes: CHUNK_SIZE * 2 });
    await flushAsync();
    expect(sink.byType(FrameType.CHUNK)).toHaveLength(chunkCount);
    expect(sink.jsonPayloads<FileDoneMessage>(FrameType.FILE_DONE)).toEqual([
      { fileId: 'f-win', size, tailCrc: crcOf(content), tailFrom: 0 },
    ]);
  });

  test('resume: first CHUNK offset equals resumeOffset', async () => {
    const size = CHUNK_SIZE * 3 + HALF_CHUNK;
    const content = makeContent(size);
    const { sender, sink } = makeSender('f-res', size, content);

    sender.start();
    sender.handleOfferAck({
      fileId: 'f-res',
      accept: true,
      resumeOffset: CHUNK_SIZE,
    });
    await flushAsync();

    const chunks = sink
      .byType(FrameType.CHUNK)
      .map(f => decodeChunkPayload(f.payload));
    expect(chunks.map(c => c.meta.offset)).toEqual([
      CHUNK_SIZE,
      CHUNK_SIZE * 2,
      CHUNK_SIZE * 3,
    ]);
    expect(
      chunks[0].data.equals(sub(content, CHUNK_SIZE, CHUNK_SIZE * 2)),
    ).toBe(true);
    expect(chunks[2].data.length).toBe(HALF_CHUNK);
    expect(sink.jsonPayloads<FileDoneMessage>(FrameType.FILE_DONE)).toEqual([
      { fileId: 'f-res', size, tailCrc: crcOf(content, CHUNK_SIZE), tailFrom: CHUNK_SIZE },
    ]);
  });

  test('cancel mid-transfer: stops the loop, sends CANCEL, emits onCancelled once', async () => {
    const size = CHUNK_SIZE * (SEND_WINDOW + 2);
    const { sender, sink, events } = makeSender('f-can', size, makeContent(size));

    sender.start();
    sender.handleOfferAck({ fileId: 'f-can', accept: true, resumeOffset: 0 });
    await flushAsync();
    expect(sink.byType(FrameType.CHUNK)).toHaveLength(SEND_WINDOW);

    sender.cancel();
    expect(sink.jsonPayloads<CancelMessage>(FrameType.CANCEL)).toEqual([
      { fileId: 'f-can' },
    ]);
    expect(events.onCancelled).toHaveBeenCalledWith('f-can');

    // Late acks must not restart the loop.
    sender.handleChunkAck({ fileId: 'f-can', receivedBytes: CHUNK_SIZE });
    await flushAsync();
    expect(sink.byType(FrameType.CHUNK)).toHaveLength(SEND_WINDOW);
    expect(sink.byType(FrameType.FILE_DONE)).toHaveLength(0);

    // Terminal state: everything is a no-op now.
    sender.cancel();
    sender.handleFileOk({ fileId: 'f-can' });
    expect(events.onCancelled).toHaveBeenCalledTimes(1);
    expect(events.onDone).not.toHaveBeenCalled();
  });

  test('peer cancel mid-transfer: stops the loop without echoing CANCEL', async () => {
    const size = CHUNK_SIZE * (SEND_WINDOW + 2);
    const { sender, sink, events } = makeSender('f-pcan', size, makeContent(size));

    sender.start();
    sender.handleOfferAck({ fileId: 'f-pcan', accept: true, resumeOffset: 0 });
    await flushAsync();

    sender.handlePeerCancel();
    expect(sink.byType(FrameType.CANCEL)).toHaveLength(0);
    expect(events.onCancelled).toHaveBeenCalledWith('f-pcan');

    sender.handleChunkAck({ fileId: 'f-pcan', receivedBytes: CHUNK_SIZE });
    await flushAsync();
    expect(sink.byType(FrameType.CHUNK)).toHaveLength(SEND_WINDOW);
  });

  test('zero-byte file: no chunks, straight to FILE_DONE after accept', async () => {
    const { sender, sink, events } = makeSender('f-zero', 0, Buffer.alloc(0));

    sender.start();
    sender.handleOfferAck({ fileId: 'f-zero', accept: true, resumeOffset: 0 });
    await flushAsync();

    expect(jest.mocked(filesystem.readChunk)).not.toHaveBeenCalled();
    expect(sink.byType(FrameType.CHUNK)).toHaveLength(0);
    expect(sink.jsonPayloads<FileDoneMessage>(FrameType.FILE_DONE)).toEqual([
      { fileId: 'f-zero', size: 0, tailCrc: crcOf(Buffer.alloc(0)), tailFrom: 0 },
    ]);

    sender.handleFileOk({ fileId: 'f-zero' });
    expect(events.onDone).toHaveBeenCalledWith('f-zero');
  });
});

describe('FileReceiver', () => {
  function makeReceiver(offer: OfferMessage): {
    receiver: FileReceiver;
    sink: FakeSink;
    events: ReturnType<typeof makeReceiverEvents>;
  } {
    const sink = new FakeSink();
    const events = makeReceiverEvents();
    const receiver = new FileReceiver(sink, offer, events);
    return { receiver, sink, events };
  }

  test('happy path: OFFER_ACK, chunk appends + acks, finalize, FILE_OK', async () => {
    const size = CHUNK_SIZE * 2 + HALF_CHUNK;
    const content = makeContent(size);
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-happy',
      name: 'doc.pdf',
      size,
    });
    expect(receiver.fileId).toBe('r-happy');
    expect(receiver.name).toBe('doc.pdf');
    expect(receiver.size).toBe(size);

    await receiver.start();
    expect(sink.jsonPayloads<OfferAckMessage>(FrameType.OFFER_ACK)).toEqual([
      { fileId: 'r-happy', accept: true, resumeOffset: 0 },
    ]);

    for (const offset of [0, CHUNK_SIZE, CHUNK_SIZE * 2]) {
      const data = sub(content, offset, Math.min(offset + CHUNK_SIZE, size));
      await receiver.handleChunk({ fileId: 'r-happy', offset }, data);
    }
    expect(sink.jsonPayloads<ChunkAckMessage>(FrameType.CHUNK_ACK)).toEqual([
      { fileId: 'r-happy', receivedBytes: CHUNK_SIZE },
      { fileId: 'r-happy', receivedBytes: CHUNK_SIZE * 2 },
      { fileId: 'r-happy', receivedBytes: size },
    ]);
    expect(events.onProgress).toHaveBeenCalled();

    await receiver.handleFileDone({
      fileId: 'r-happy',
      size,
      tailCrc: crcOf(content),
      tailFrom: 0,
    });
    expect(jest.mocked(filesystem.finalizePartial)).toHaveBeenCalledWith(
      'r-happy',
      'doc.pdf',
    );
    expect(sink.jsonPayloads<FileOkMessage>(FrameType.FILE_OK)).toEqual([
      { fileId: 'r-happy' },
    ]);
    expect(events.onCompleted).toHaveBeenCalledWith(
      'r-happy',
      '/fake/received/doc.pdf',
      'doc.pdf',
      size,
    );
    expect(fakeFs.__files.get('/fake/received/doc.pdf')?.equals(content)).toBe(
      true,
    );
    expect(fakeFs.__files.has('/fake/partial/r-happy.part')).toBe(false);
    expect(events.onFailed).not.toHaveBeenCalled();
  });

  test('resume: acks the existing .part size', async () => {
    fakeFs.__files.set('/fake/partial/r-res.part', makeContent(CHUNK_SIZE));
    const { receiver, sink } = makeReceiver({
      fileId: 'r-res',
      name: 'big.zip',
      size: CHUNK_SIZE * 2,
    });

    await receiver.start();
    expect(sink.jsonPayloads<OfferAckMessage>(FrameType.OFFER_ACK)).toEqual([
      { fileId: 'r-res', accept: true, resumeOffset: CHUNK_SIZE },
    ]);
  });

  test('stale .part bigger than the offer: deleted, resumeOffset 0', async () => {
    fakeFs.__files.set('/fake/partial/r-stale.part', makeContent(CHUNK_SIZE * 3));
    const { receiver, sink } = makeReceiver({
      fileId: 'r-stale',
      name: 'small.txt',
      size: CHUNK_SIZE,
    });

    await receiver.start();
    expect(jest.mocked(filesystem.deletePartial)).toHaveBeenCalledWith('r-stale');
    expect(fakeFs.__files.has('/fake/partial/r-stale.part')).toBe(false);
    expect(sink.jsonPayloads<OfferAckMessage>(FrameType.OFFER_ACK)).toEqual([
      { fileId: 'r-stale', accept: true, resumeOffset: 0 },
    ]);
  });

  test('chunk offset mismatch: FILE_FAIL, onFailed, transfer dead', async () => {
    const size = CHUNK_SIZE * 2;
    const content = makeContent(size);
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-off',
      name: 'x.bin',
      size,
    });
    await receiver.start();

    // Expected offset 0, got CHUNK_SIZE.
    await receiver.handleChunk(
      { fileId: 'r-off', offset: CHUNK_SIZE },
      sub(content, CHUNK_SIZE),
    );
    const fails = sink.jsonPayloads<FileFailMessage>(FrameType.FILE_FAIL);
    expect(fails).toHaveLength(1);
    expect(fails[0].fileId).toBe('r-off');
    expect(events.onFailed).toHaveBeenCalledWith('r-off', expect.any(String));
    expect(jest.mocked(filesystem.appendChunk)).not.toHaveBeenCalled();

    // Dead: all further input is ignored.
    await receiver.handleChunk(
      { fileId: 'r-off', offset: 0 },
      sub(content, 0, CHUNK_SIZE),
    );
    await receiver.handleFileDone({ fileId: 'r-off', size, tailCrc: 0, tailFrom: 0 });
    expect(sink.byType(FrameType.CHUNK_ACK)).toHaveLength(0);
    expect(sink.byType(FrameType.FILE_OK)).toHaveLength(0);
    expect(events.onFailed).toHaveBeenCalledTimes(1);
  });

  test('FILE_DONE size mismatch: FILE_FAIL, keeps the .part', async () => {
    const size = CHUNK_SIZE * 2;
    const content = makeContent(size);
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-size',
      name: 'y.bin',
      size,
    });
    await receiver.start();
    await receiver.handleChunk(
      { fileId: 'r-size', offset: 0 },
      sub(content, 0, CHUNK_SIZE),
    );

    // Sender claims the full size but only one chunk was written.
    await receiver.handleFileDone({ fileId: 'r-size', size, tailCrc: 0, tailFrom: 0 });
    const fails = sink.jsonPayloads<FileFailMessage>(FrameType.FILE_FAIL);
    expect(fails).toHaveLength(1);
    expect(fails[0].fileId).toBe('r-size');
    expect(events.onFailed).toHaveBeenCalledWith('r-size', expect.any(String));
    expect(jest.mocked(filesystem.finalizePartial)).not.toHaveBeenCalled();
    expect(sink.byType(FrameType.FILE_OK)).toHaveLength(0);
    expect(fakeFs.__files.get('/fake/partial/r-size.part')?.length).toBe(
      CHUNK_SIZE,
    );
  });

  test('cancel mid-transfer: sends CANCEL, keeps the .part, goes dead', async () => {
    const size = CHUNK_SIZE * 2;
    const content = makeContent(size);
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-can',
      name: 'z.bin',
      size,
    });
    await receiver.start();
    await receiver.handleChunk(
      { fileId: 'r-can', offset: 0 },
      sub(content, 0, CHUNK_SIZE),
    );

    receiver.cancel();
    expect(sink.jsonPayloads<CancelMessage>(FrameType.CANCEL)).toEqual([
      { fileId: 'r-can' },
    ]);
    expect(events.onCancelled).toHaveBeenCalledWith('r-can');
    expect(fakeFs.__files.get('/fake/partial/r-can.part')?.length).toBe(
      CHUNK_SIZE,
    );

    // Dead: further chunks are ignored, cancel is idempotent.
    await receiver.handleChunk(
      { fileId: 'r-can', offset: CHUNK_SIZE },
      sub(content, CHUNK_SIZE),
    );
    receiver.cancel();
    expect(sink.byType(FrameType.CHUNK_ACK)).toHaveLength(1);
    expect(events.onCancelled).toHaveBeenCalledTimes(1);
  });

  test('peer cancel mid-transfer: keeps the .part without echoing CANCEL', async () => {
    const size = CHUNK_SIZE * 2;
    const content = makeContent(size);
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-pcan',
      name: 'w.bin',
      size,
    });
    await receiver.start();
    await receiver.handleChunk(
      { fileId: 'r-pcan', offset: 0 },
      sub(content, 0, CHUNK_SIZE),
    );

    receiver.handlePeerCancel();
    expect(sink.byType(FrameType.CANCEL)).toHaveLength(0);
    expect(events.onCancelled).toHaveBeenCalledWith('r-pcan');
    expect(fakeFs.__files.get('/fake/partial/r-pcan.part')?.length).toBe(
      CHUNK_SIZE,
    );

    await receiver.handleFileDone({ fileId: 'r-pcan', size, tailCrc: 0, tailFrom: 0 });
    expect(sink.byType(FrameType.FILE_OK)).toHaveLength(0);
  });

  test('zero-byte file: FILE_DONE with no chunks finalizes an empty file', async () => {
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-zero',
      name: 'empty.bin',
      size: 0,
    });

    await receiver.start();
    expect(sink.jsonPayloads<OfferAckMessage>(FrameType.OFFER_ACK)).toEqual([
      { fileId: 'r-zero', accept: true, resumeOffset: 0 },
    ]);

    await receiver.handleFileDone({
      fileId: 'r-zero',
      size: 0,
      tailCrc: crcOf(Buffer.alloc(0)),
      tailFrom: 0,
    });
    expect(sink.jsonPayloads<FileOkMessage>(FrameType.FILE_OK)).toEqual([
      { fileId: 'r-zero' },
    ]);
    expect(events.onCompleted).toHaveBeenCalledWith(
      'r-zero',
      '/fake/received/empty.bin',
      'empty.bin',
      0,
    );
    expect(fakeFs.__files.get('/fake/received/empty.bin')?.length).toBe(0);
    expect(events.onFailed).not.toHaveBeenCalled();
  });

  test('CRC mismatch on FILE_DONE: FILE_FAIL, deletes the corrupt .part', async () => {
    const size = CHUNK_SIZE * 2;
    const content = makeContent(size);
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-crc',
      name: 'c.bin',
      size,
    });
    await receiver.start();
    for (const offset of [0, CHUNK_SIZE]) {
      await receiver.handleChunk(
        { fileId: 'r-crc', offset },
        sub(content, offset, offset + CHUNK_SIZE),
      );
    }

    // Size matches but the sender's checksum does not: corruption in transit.
    await receiver.handleFileDone({
      fileId: 'r-crc',
      size,
      tailCrc: crcOf(content) ^ 0xdead,
      tailFrom: 0,
    });

    const fails = sink.jsonPayloads<FileFailMessage>(FrameType.FILE_FAIL);
    expect(fails).toHaveLength(1);
    expect(fails[0].fileId).toBe('r-crc');
    expect(fails[0].error).toMatch(/CRC/);
    expect(events.onFailed).toHaveBeenCalledWith('r-crc', expect.any(String));
    expect(jest.mocked(filesystem.finalizePartial)).not.toHaveBeenCalled();
    expect(jest.mocked(filesystem.deletePartial)).toHaveBeenCalledWith('r-crc');
    expect(sink.byType(FrameType.FILE_OK)).toHaveLength(0);
  });

  test('valid CRC on FILE_DONE finalizes normally', async () => {
    const size = CHUNK_SIZE + HALF_CHUNK;
    const content = makeContent(size);
    const { receiver, sink, events } = makeReceiver({
      fileId: 'r-crcok',
      name: 'ok.bin',
      size,
    });
    await receiver.start();
    for (const offset of [0, CHUNK_SIZE]) {
      await receiver.handleChunk(
        { fileId: 'r-crcok', offset },
        sub(content, offset, Math.min(offset + CHUNK_SIZE, size)),
      );
    }

    await receiver.handleFileDone({
      fileId: 'r-crcok',
      size,
      tailCrc: crcOf(content),
      tailFrom: 0,
    });

    expect(sink.jsonPayloads<FileOkMessage>(FrameType.FILE_OK)).toEqual([
      { fileId: 'r-crcok' },
    ]);
    expect(events.onCompleted).toHaveBeenCalled();
    expect(events.onFailed).not.toHaveBeenCalled();
  });
});
