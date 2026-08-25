/**
 * FileReceiver — receives one offered file:
 * OFFER_ACK(resumeOffset) → sequential CHUNK validate+append → CHUNK_ACK →
 * FILE_DONE verify+finalize → FILE_OK.
 *
 * The .part file is always kept on cancel/failure so a later re-offer of the
 * same fileId can resume from where it stopped.
 */

import { Buffer } from 'buffer';

import {
  FrameType,
  PROGRESS_UPDATE_INTERVAL_MS,
  SPEED_WINDOW_MS,
} from '../constants';
import { encodeJsonFrame } from '../protocol/framing';
import type {
  CancelMessage,
  ChunkAckMessage,
  ChunkMeta,
  FileDoneMessage,
  FileFailMessage,
  FileOkMessage,
  OfferAckMessage,
  OfferMessage,
} from '../protocol/types';
import { Crc32 } from '../services/crc32';
import {
  appendChunk,
  deletePartial,
  ensureDirs,
  finalizePartial,
  getPartialSize,
  partialPathFor,
} from '../services/filesystem';
import type { FrameSink } from './FileSender';

export type { FrameSink } from './FileSender';

export interface ReceiverEvents {
  onProgress(fileId: string, bytesReceived: number, bps: number): void;
  onCompleted(
    fileId: string,
    savedPath: string,
    name: string,
    size: number,
  ): void;
  onFailed(fileId: string, error: string): void;
  onCancelled(fileId: string): void;
}

type ReceiverState =
  | 'idle' // constructed, OFFER_ACK not yet sent
  | 'receiving' // acked, appending chunks
  | 'completed'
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

export class FileReceiver {
  readonly fileId: string;
  readonly name: string;
  readonly size: number;

  private readonly sink: FrameSink;
  private readonly events: ReceiverEvents;
  private readonly meter = new ProgressMeter();

  private state: ReceiverState = 'idle';
  /** Current size of the .part file; the only offset we accept next. */
  private bytesWritten = 0;
  /** Offset the CRC accumulation started from (== the resumeOffset we sent). */
  private tailFrom = 0;
  /** Running CRC32 over every byte appended this session (from tailFrom on). */
  private readonly tailCrc = new Crc32();

  constructor(sink: FrameSink, offer: OfferMessage, events: ReceiverEvents) {
    this.sink = sink;
    this.events = events;
    this.fileId = offer.fileId;
    this.name = offer.name;
    this.size = offer.size;
  }

  /** Stats the existing .part (if any) and sends OFFER_ACK{resumeOffset}. */
  async start(): Promise<void> {
    if (this.state !== 'idle') {
      return;
    }
    this.state = 'receiving';
    try {
      await ensureDirs();
      let resumeOffset = await getPartialSize(this.fileId);
      if (resumeOffset > this.size) {
        // Stale/corrupt partial (bigger than the offered file): start over.
        await deletePartial(this.fileId);
        resumeOffset = 0;
      }
      if (this.state !== 'receiving') {
        return; // cancelled while awaiting the filesystem
      }
      this.bytesWritten = resumeOffset;
      this.tailFrom = resumeOffset;
      this.meter.begin(Date.now());
      const ack: OfferAckMessage = {
        fileId: this.fileId,
        accept: true,
        resumeOffset,
      };
      this.sink.sendFrame(encodeJsonFrame(FrameType.OFFER_ACK, ack));
    } catch (err) {
      this.fail(err instanceof Error ? err.message : String(err));
    }
  }

  /** Validates the chunk offset, appends to .part, replies CHUNK_ACK. */
  async handleChunk(meta: ChunkMeta, data: Buffer): Promise<void> {
    if (this.state !== 'receiving') {
      return;
    }
    if (meta.offset !== this.bytesWritten) {
      this.fail(
        `chunk offset mismatch: expected ${this.bytesWritten}, got ${meta.offset}`,
      );
      return;
    }
    try {
      await appendChunk(partialPathFor(this.fileId), data);
    } catch (err) {
      this.fail(err instanceof Error ? err.message : String(err));
      return;
    }
    if (this.state !== 'receiving') {
      return; // cancelled while appending
    }
    this.tailCrc.update(data);
    this.bytesWritten += data.length;
    const ack: ChunkAckMessage = {
      fileId: this.fileId,
      receivedBytes: this.bytesWritten,
    };
    this.sink.sendFrame(encodeJsonFrame(FrameType.CHUNK_ACK, ack));
    const now = Date.now();
    this.meter.record(data.length, now);
    if (this.meter.shouldEmit(now)) {
      this.events.onProgress(this.fileId, this.bytesWritten, this.meter.bps(now));
    }
  }

  /** Verifies total size, finalizes the .part, replies FILE_OK. */
  async handleFileDone(msg: FileDoneMessage): Promise<void> {
    if (this.state !== 'receiving') {
      return;
    }
    if (this.bytesWritten !== msg.size) {
      // Keep the .part so a future re-offer can resume.
      this.fail(
        `size mismatch: wrote ${this.bytesWritten}, sender reports ${msg.size}`,
      );
      return;
    }
    // Integrity check: our CRC over the received tail must match the sender's,
    // and both must cover the same byte range. A mismatch means the bytes on
    // disk are corrupt, so the .part is discarded (no partial resume of junk).
    if (msg.tailFrom !== this.tailFrom || msg.tailCrc !== this.tailCrc.digest()) {
      try {
        await deletePartial(this.fileId);
      } catch (err) {
        console.warn('[FileReceiver] deletePartial after CRC fail:', err);
      }
      this.fail(
        `CRC mismatch: file corrupted in transit (from ${this.tailFrom})`,
      );
      return;
    }
    try {
      if (this.bytesWritten === 0) {
        // Zero-byte transfer: no chunk ever created the .part; append an
        // empty chunk so finalizePartial has a file to rename.
        await appendChunk(partialPathFor(this.fileId), Buffer.alloc(0));
      }
      const savedPath = await finalizePartial(this.fileId, this.name);
      if (this.state !== 'receiving') {
        return; // cancelled while finalizing
      }
      this.state = 'completed';
      const ok: FileOkMessage = { fileId: this.fileId };
      this.sink.sendFrame(encodeJsonFrame(FrameType.FILE_OK, ok));
      this.events.onCompleted(this.fileId, savedPath, this.name, this.size);
    } catch (err) {
      this.fail(err instanceof Error ? err.message : String(err));
    }
  }

  /** Peer sent CANCEL: stop, keep the .part, no frame is echoed back. */
  handlePeerCancel(): void {
    if (this.isTerminal()) {
      return;
    }
    this.state = 'cancelled';
    this.events.onCancelled(this.fileId);
  }

  /** Local user cancel: notify the peer with CANCEL, keep the .part. */
  cancel(): void {
    if (this.isTerminal()) {
      return;
    }
    this.state = 'cancelled';
    const msg: CancelMessage = { fileId: this.fileId };
    this.sink.sendFrame(encodeJsonFrame(FrameType.CANCEL, msg));
    this.events.onCancelled(this.fileId);
  }

  private isTerminal(): boolean {
    return (
      this.state === 'completed' ||
      this.state === 'failed' ||
      this.state === 'cancelled'
    );
  }

  /** Marks the transfer dead, notifies the peer and the app. Keeps the .part. */
  private fail(error: string): void {
    if (this.isTerminal()) {
      return;
    }
    this.state = 'failed';
    console.warn('[FileReceiver] transfer failed:', error);
    const msg: FileFailMessage = { fileId: this.fileId, error };
    this.sink.sendFrame(encodeJsonFrame(FrameType.FILE_FAIL, msg));
    this.events.onFailed(this.fileId, error);
  }
}
