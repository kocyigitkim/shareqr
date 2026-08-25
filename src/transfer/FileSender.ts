/**
 * FileSender — streams one file to the peer:
 * OFFER → windowed CHUNK loop (from resumeOffset) → FILE_DONE.
 *
 * Flow control: at most SEND_WINDOW chunks may be un-ACKed at any time
 * (outstanding = sent chunks − acked chunks). A single async read pump
 * reads CHUNK_SIZE slices ahead while the window has room and bytes remain,
 * so no more than SEND_WINDOW chunks are ever held in memory.
 */

import type { Buffer } from 'buffer';

import {
  CHUNK_SIZE,
  FrameType,
  PROGRESS_UPDATE_INTERVAL_MS,
  SEND_WINDOW,
  SPEED_WINDOW_MS,
} from '../constants';
import { encodeChunkFrame, encodeJsonFrame } from '../protocol/framing';
import type {
  CancelMessage,
  ChunkAckMessage,
  FileDoneMessage,
  FileFailMessage,
  FileOkMessage,
  OfferAckMessage,
  OfferMessage,
  PickedFile,
} from '../protocol/types';
import { Crc32 } from '../services/crc32';
import { readChunk } from '../services/filesystem';

export type FrameSink = { sendFrame(frame: Buffer): void };

export interface SenderEvents {
  onProgress(fileId: string, bytesSent: number, bps: number): void;
  onDone(fileId: string): void;
  onFailed(fileId: string, error: string): void;
  onCancelled(fileId: string): void;
}

const FILE_URI_PREFIX = 'file://';

type SenderState =
  | 'idle' // constructed, OFFER not yet sent
  | 'offered' // OFFER sent, awaiting OFFER_ACK
  | 'sending' // chunk loop active
  | 'paused' // user-paused; pump is idle, resumes from nextOffset
  | 'finishing' // all bytes sent, FILE_DONE sent, awaiting FILE_OK
  | 'done'
  | 'failed'
  | 'cancelled';

/**
 * Throttled progress emission + sliding-window speed calculation.
 * Timer-free by design: state is advanced on each record/emit call, so no
 * timers can be left running after the transfer reaches a terminal state.
 */
class ProgressMeter {
  private samples: Array<{ ts: number; bytes: number }> = [];
  private startTs = 0;
  private lastEmitTs = 0;

  begin(now: number): void {
    this.startTs = now;
  }

  record(bytes: number, now: number): void {
    this.samples.push({ ts: now, bytes });
    this.prune(now);
  }

  /** Bytes/sec over the last SPEED_WINDOW_MS of samples. */
  bps(now: number): number {
    this.prune(now);
    const windowMs = Math.min(now - this.startTs, SPEED_WINDOW_MS);
    if (windowMs <= 0) {
      return 0;
    }
    let total = 0;
    for (const sample of this.samples) {
      total += sample.bytes;
    }
    return (total * 1000) / windowMs;
  }

  /** True at most once per PROGRESS_UPDATE_INTERVAL_MS. */
  shouldEmit(now: number): boolean {
    if (now - this.lastEmitTs < PROGRESS_UPDATE_INTERVAL_MS) {
      return false;
    }
    this.lastEmitTs = now;
    return true;
  }

  private prune(now: number): void {
    const cutoff = now - SPEED_WINDOW_MS;
    while (this.samples.length > 0 && this.samples[0].ts <= cutoff) {
      this.samples.shift();
    }
  }
}

export class FileSender {
  readonly fileId: string;

  private readonly sink: FrameSink;
  private readonly file: PickedFile;
  private readonly events: SenderEvents;
  /** Filesystem path of the file (uri with any file:// prefix stripped). */
  private readonly localPath: string;
  private readonly meter = new ProgressMeter();

  private state: SenderState = 'idle';
  /** Absolute file offset the next chunk will be read from. */
  private nextOffset = 0;
  /** Offset the CRC accumulation started from (== the peer's resumeOffset). */
  private tailFrom = 0;
  /** Running CRC32 over every byte sent this session (from tailFrom onward). */
  private readonly tailCrc = new Crc32();
  /** End offsets of sent-but-unacknowledged chunks (FIFO). */
  private readonly unackedChunkEnds: number[] = [];
  /** True while the async read pump is running (guards double-reads). */
  private pumping = false;

  constructor(
    sink: FrameSink,
    file: PickedFile,
    fileId: string,
    events: SenderEvents,
  ) {
    this.sink = sink;
    this.file = file;
    this.fileId = fileId;
    this.events = events;
    this.localPath = file.uri.startsWith(FILE_URI_PREFIX)
      ? file.uri.slice(FILE_URI_PREFIX.length)
      : file.uri;
  }

  /** Sends the OFFER frame. */
  start(): void {
    if (this.state !== 'idle') {
      return;
    }
    this.state = 'offered';
    const offer: OfferMessage = {
      fileId: this.fileId,
      name: this.file.name,
      size: this.file.size,
      mime: this.file.mime, // dropped by JSON.stringify when undefined
    };
    this.sink.sendFrame(encodeJsonFrame(FrameType.OFFER, offer));
  }

  /** Begins the windowed chunk loop from the peer's resumeOffset. */
  handleOfferAck(msg: OfferAckMessage): void {
    if (this.state !== 'offered') {
      return;
    }
    if (!msg.accept) {
      this.state = 'failed';
      this.events.onFailed(this.fileId, 'offer rejected by peer');
      return;
    }
    this.state = 'sending';
    this.nextOffset = Math.max(0, Math.min(msg.resumeOffset, this.file.size));
    this.tailFrom = this.nextOffset;
    this.meter.begin(Date.now());
    if (this.nextOffset >= this.file.size) {
      // Zero-byte file or fully-resumed transfer: nothing left to send.
      this.finish();
      return;
    }
    this.pump();
  }

  handleChunkAck(msg: ChunkAckMessage): void {
    if (this.isTerminal()) {
      return;
    }
    while (
      this.unackedChunkEnds.length > 0 &&
      this.unackedChunkEnds[0] <= msg.receivedBytes
    ) {
      this.unackedChunkEnds.shift();
    }
    this.pump();
  }

  handleFileOk(_msg: FileOkMessage): void {
    if (this.isTerminal()) {
      return;
    }
    this.state = 'done';
    this.events.onDone(this.fileId);
  }

  handleFileFail(msg: FileFailMessage): void {
    if (this.isTerminal()) {
      return;
    }
    this.state = 'failed';
    this.events.onFailed(this.fileId, msg.error);
  }

  /** Peer sent CANCEL: stop the loop, no frame is echoed back. */
  handlePeerCancel(): void {
    if (this.isTerminal()) {
      return;
    }
    this.state = 'cancelled';
    this.events.onCancelled(this.fileId);
  }

  /** Local user cancel: stop the loop and notify the peer with CANCEL. */
  cancel(): void {
    if (this.isTerminal()) {
      return;
    }
    this.state = 'cancelled';
    const msg: CancelMessage = { fileId: this.fileId };
    this.sink.sendFrame(encodeJsonFrame(FrameType.CANCEL, msg));
    this.events.onCancelled(this.fileId);
  }

  /** Suspends the chunk pump; the current in-flight chunk completes first. */
  pause(): void {
    if (this.state !== 'sending') {
      return;
    }
    this.state = 'paused';
  }

  /** Resumes the chunk pump from where it left off. */
  resume(): void {
    if (this.state !== 'paused') {
      return;
    }
    this.state = 'sending';
    this.pump();
  }

  private isTerminal(): boolean {
    return (
      this.state === 'done' ||
      this.state === 'failed' ||
      this.state === 'cancelled'
    );
  }

  /** Starts the read pump unless one is already in flight. */
  private pump(): void {
    if (this.pumping || this.state !== 'sending') {
      return;
    }
    this.pumping = true;
    void this.runPump(); // never rejects: all errors handled inside
  }

  private async runPump(): Promise<void> {
    try {
      while (
        this.state === 'sending' &&
        this.unackedChunkEnds.length < SEND_WINDOW &&
        this.nextOffset < this.file.size
      ) {
        const offset = this.nextOffset;
        const length = Math.min(CHUNK_SIZE, this.file.size - offset);
        const data = await readChunk(this.localPath, offset, length);
        if (this.state !== 'sending') {
          return; // cancelled/failed while reading
        }
        if (data.length === 0) {
          throw new Error(`empty read at offset ${offset}`);
        }
        this.sink.sendFrame(
          encodeChunkFrame({ fileId: this.fileId, offset }, data),
        );
        this.tailCrc.update(data);
        this.nextOffset = offset + data.length;
        this.unackedChunkEnds.push(this.nextOffset);
        const now = Date.now();
        this.meter.record(data.length, now);
        if (this.meter.shouldEmit(now)) {
          this.events.onProgress(this.fileId, this.nextOffset, this.meter.bps(now));
        }
      }
      if (this.state === 'sending' && this.nextOffset >= this.file.size) {
        this.finish();
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.warn('[FileSender] chunk read/send failed:', error);
      if (!this.isTerminal()) {
        this.state = 'failed';
        const msg: FileFailMessage = { fileId: this.fileId, error };
        this.sink.sendFrame(encodeJsonFrame(FrameType.FILE_FAIL, msg));
        this.events.onFailed(this.fileId, error);
      }
    } finally {
      this.pumping = false;
    }
  }

  /** All bytes are on the wire: announce completion (with the integrity
   * checksum over the bytes sent this session) and await FILE_OK. */
  private finish(): void {
    this.state = 'finishing';
    const msg: FileDoneMessage = {
      fileId: this.fileId,
      size: this.file.size,
      tailCrc: this.tailCrc.digest(),
      tailFrom: this.tailFrom,
    };
    this.sink.sendFrame(encodeJsonFrame(FrameType.FILE_DONE, msg));
  }
}
