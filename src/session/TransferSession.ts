/**
 * TransferSession — owns ONE authenticated TCP socket (host or guest side;
 * the protocol is symmetric after the handshake). Parses inbound frames,
 * routes them to per-file FileSender / FileReceiver state machines, runs the
 * outgoing send queue (one active file at a time), keeps the link alive with
 * PING/PONG plus an idle watchdog, and mirrors transfer state into the
 * zustand session store.
 */

import { Buffer } from 'buffer';
import type TcpSocket from 'react-native-tcp-socket';

import { FrameType, IDLE_TIMEOUT_MS, PING_INTERVAL_MS } from '../constants';
import {
  decodeChunkPayload,
  encodeFrame,
  FrameParser,
} from '../protocol/framing';
import {
  parseCancel,
  parseChunkAck,
  parseFileDone,
  parseFileFail,
  parseFileOk,
  parseOffer,
  parseOfferAck,
} from '../protocol/messages';
import { FramingError } from '../protocol/types';
import type {
  ChunkMeta,
  Frame,
  OfferMessage,
  PickedFile,
  TransferStatus,
} from '../protocol/types';
import { generateFileId } from '../services/token';
import { useSessionStore } from '../store/useSessionStore';
import { FileSender } from '../transfer/FileSender';
import type { FrameSink, SenderEvents } from '../transfer/FileSender';
import { FileReceiver } from '../transfer/FileReceiver';
import type { ReceiverEvents } from '../transfer/FileReceiver';

/**
 * Grace period between writing BYE and destroying the socket so the native
 * layer can flush the frame. A session-internal detail, so it lives here
 * rather than in src/constants.ts.
 */
const BYE_FLUSH_MS = 100;

/** Store error recorded on transfers aborted by the session going away. */
const CONNECTION_CLOSED = 'connection closed';

const TERMINAL_STATUSES: ReadonlySet<TransferStatus> = new Set<TransferStatus>(
  ['completed', 'failed', 'cancelled'],
);

/**
 * Parser (and any frames that arrived coalesced with HELLO_ACK and were
 * already decoded) handed over by the code that performed the handshake on
 * this socket. Reusing the SAME parser instance guarantees no bytes between
 * handshake and session are lost.
 */
export interface SessionHandover {
  parser: FrameParser;
  bufferedFrames: Frame[];
}

interface QueuedFile {
  fileId: string;
  file: PickedFile;
}

/**
 * Normalizes socket 'data' payloads to OUR Buffer. The param is typed
 * `string | Uint8Array` because react-native-tcp-socket ships its own older
 * `buffer` typings — Uint8Array is the common supertype of both Buffers.
 * Strings only occur after setEncoding(), which we never call.
 */
function toBuffer(data: string | Uint8Array): Buffer {
  if (typeof data === 'string') {
    return Buffer.from(data, 'utf8');
  }
  // In practice the lib always hands us a real Buffer (isBuffer is true and
  // this is zero-copy); the copying fallback only satisfies the type system.
  return Buffer.isBuffer(data) ? data : Buffer.from(data);
}

export class TransferSession {
  readonly peerName: string;

  private readonly socket: TcpSocket.Socket;
  private readonly onClosed: (reason: string | null) => void;
  private readonly parser: FrameParser;

  private readonly receivers = new Map<string, FileReceiver>();
  /** Per-file promise chains keeping async disk appends strictly ordered. */
  private readonly chunkChains = new Map<string, Promise<void>>();

  private readonly sendQueue: QueuedFile[] = [];
  private activeSender: FileSender | null = null;

  private closed = false;
  private lastInboundAt = Date.now();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private byeTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly sink: FrameSink = {
    sendFrame: (frame: Buffer): void => {
      if (this.closed) {
        return;
      }
      try {
        this.socket.write(frame, undefined, err => {
          if (err) {
            console.warn('[TransferSession] socket write failed:', err.message);
          }
        });
      } catch (err) {
        console.warn('[TransferSession] socket write threw:', err);
      }
    },
  };

  private readonly senderEvents: SenderEvents = {
    onProgress: (fileId, bytesSent, bps) => {
      useSessionStore
        .getState()
        .updateTransfer(fileId, { bytesTransferred: bytesSent, bps });
    },
    onDone: fileId => {
      const store = useSessionStore.getState();
      const transfer = store.transfers[fileId];
      store.updateTransfer(fileId, {
        status: 'completed',
        bytesTransferred: transfer !== undefined ? transfer.size : 0,
        bps: 0,
      });
      this.senderFinished(fileId);
    },
    onFailed: (fileId, error) => {
      useSessionStore
        .getState()
        .updateTransfer(fileId, { status: 'failed', error, bps: 0 });
      this.senderFinished(fileId);
    },
    onCancelled: fileId => {
      useSessionStore
        .getState()
        .updateTransfer(fileId, { status: 'cancelled', bps: 0 });
      this.senderFinished(fileId);
    },
  };

  private readonly receiverEvents: ReceiverEvents = {
    onProgress: (fileId, bytesReceived, bps) => {
      useSessionStore
        .getState()
        .updateTransfer(fileId, { bytesTransferred: bytesReceived, bps });
    },
    onCompleted: (fileId, savedPath, name, size) => {
      const store = useSessionStore.getState();
      store.updateTransfer(fileId, {
        status: 'completed',
        bytesTransferred: size,
        bps: 0,
        savedPath,
      });
      store.addReceivedFile({
        name,
        path: savedPath,
        size,
        receivedAt: Date.now(),
      });
      this.dropReceiver(fileId);
    },
    onFailed: (fileId, error) => {
      useSessionStore
        .getState()
        .updateTransfer(fileId, { status: 'failed', error, bps: 0 });
      this.dropReceiver(fileId);
    },
    onCancelled: fileId => {
      useSessionStore
        .getState()
        .updateTransfer(fileId, { status: 'cancelled', bps: 0 });
      this.dropReceiver(fileId);
    },
  };

  constructor(
    socket: TcpSocket.Socket,
    peerName: string,
    onClosed: (reason: string | null) => void,
    handover?: SessionHandover,
  ) {
    this.socket = socket;
    this.peerName = peerName;
    this.onClosed = onClosed;
    this.parser = handover?.parser ?? new FrameParser();

    this.socket.on('data', this.handleData);
    this.socket.on('error', this.handleError);
    this.socket.on('close', this.handleClose);

    this.resetIdleTimer();
    this.pingTimer = setInterval(() => {
      if (Date.now() - this.lastInboundAt >= PING_INTERVAL_MS) {
        this.sink.sendFrame(encodeFrame(FrameType.PING, Buffer.alloc(0)));
      }
    }, PING_INTERVAL_MS);

    const buffered = handover?.bufferedFrames ?? [];
    if (buffered.length > 0) {
      // Deferred one microtask so a frame that closes the session (e.g. BYE)
      // cannot invoke onClosed before our creator finished wiring us up.
      // Microtasks run before the next 'data' event, so order is preserved.
      Promise.resolve()
        .then(() => {
          for (const frame of buffered) {
            if (this.closed) {
              return;
            }
            this.dispatchFrame(frame);
          }
        })
        .catch(err => {
          console.warn('[TransferSession] buffered frame dispatch failed:', err);
        });
    }
  }

  /** Enqueues files for sending; one active outgoing file at a time. */
  sendFiles(files: PickedFile[]): void {
    if (this.closed) {
      console.warn('[TransferSession] sendFiles ignored: session closed');
      return;
    }
    for (const file of files) {
      const fileId = generateFileId(file.name, file.size);
      const duplicate =
        (this.activeSender !== null && this.activeSender.fileId === fileId) ||
        this.sendQueue.some(queued => queued.fileId === fileId);
      if (duplicate) {
        console.warn('[TransferSession] already sending fileId:', fileId);
        continue;
      }
      this.sendQueue.push({ fileId, file });
      useSessionStore.getState().upsertTransfer({
        fileId,
        name: file.name,
        size: file.size,
        direction: 'send',
        status: 'pending',
        bytesTransferred: 0,
        bps: 0,
        startedAt: Date.now(),
      });
    }
    this.startNextSend();
  }

  /** Pauses the active outgoing sender; no-ops on queued or receive-side. */
  pauseTransfer(fileId: string): void {
    if (
      this.activeSender !== null &&
      this.activeSender.fileId === fileId
    ) {
      this.activeSender.pause();
      useSessionStore.getState().updateTransfer(fileId, { status: 'paused', bps: 0 });
    }
  }

  /** Resumes a paused outgoing sender. */
  resumeTransfer(fileId: string): void {
    if (
      this.activeSender !== null &&
      this.activeSender.fileId === fileId
    ) {
      this.activeSender.resume();
      useSessionStore.getState().updateTransfer(fileId, { status: 'active' });
    }
  }

  /** Cancels an in-flight or queued transfer in either direction. */
  cancelTransfer(fileId: string): void {
    if (this.activeSender !== null && this.activeSender.fileId === fileId) {
      this.activeSender.cancel(); // events update the store + start next file
      return;
    }
    const receiver = this.receivers.get(fileId);
    if (receiver !== undefined) {
      receiver.cancel();
      return;
    }
    const queuedIndex = this.sendQueue.findIndex(
      queued => queued.fileId === fileId,
    );
    if (queuedIndex >= 0) {
      this.sendQueue.splice(queuedIndex, 1);
      useSessionStore
        .getState()
        .updateTransfer(fileId, { status: 'cancelled', bps: 0 });
      return;
    }
    console.warn('[TransferSession] cancelTransfer: unknown fileId:', fileId);
  }

  /** Tears the session down. graceful → BYE first, destroy after a flush. */
  close(graceful = false): void {
    this.shutdown(graceful, null);
  }

  // -------------------------------------------------------------------------
  // Inbound socket handling
  // -------------------------------------------------------------------------

  private readonly handleData = (data: string | Uint8Array): void => {
    if (this.closed) {
      return;
    }
    this.lastInboundAt = Date.now();
    this.resetIdleTimer();
    let frames: Frame[];
    try {
      frames = this.parser.push(toBuffer(data));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn('[TransferSession] framing error, destroying:', message);
      this.shutdown(false, `framing error: ${message}`);
      return;
    }
    for (const frame of frames) {
      if (this.closed) {
        return;
      }
      this.dispatchFrame(frame);
    }
  };

  private readonly handleError = (err: Error): void => {
    console.warn('[TransferSession] socket error:', err.message);
    this.shutdown(false, `socket error: ${err.message}`);
  };

  private readonly handleClose = (hadError: boolean): void => {
    this.shutdown(false, hadError ? 'connection error' : CONNECTION_CLOSED);
  };

  private dispatchFrame(frame: Frame): void {
    try {
      switch (frame.type) {
        case FrameType.OFFER:
          this.handleOffer(parseOffer(frame.payload));
          break;
        case FrameType.CHUNK: {
          const { meta, data } = decodeChunkPayload(frame.payload);
          this.routeChunk(meta, data);
          break;
        }
        case FrameType.OFFER_ACK: {
          const msg = parseOfferAck(frame.payload);
          const sender = this.activeSenderFor(msg.fileId);
          if (sender === null) {
            console.warn('[TransferSession] OFFER_ACK for unknown fileId:', msg.fileId);
            break;
          }
          sender.handleOfferAck(msg);
          if (msg.accept) {
            this.markActiveIfPending(msg.fileId);
          }
          break;
        }
        case FrameType.CHUNK_ACK: {
          const msg = parseChunkAck(frame.payload);
          const sender = this.activeSenderFor(msg.fileId);
          if (sender === null) {
            console.warn('[TransferSession] CHUNK_ACK for unknown fileId:', msg.fileId);
            break;
          }
          sender.handleChunkAck(msg);
          break;
        }
        case FrameType.FILE_OK: {
          const msg = parseFileOk(frame.payload);
          const sender = this.activeSenderFor(msg.fileId);
          if (sender === null) {
            console.warn('[TransferSession] FILE_OK for unknown fileId:', msg.fileId);
            break;
          }
          sender.handleFileOk(msg);
          break;
        }
        case FrameType.FILE_FAIL: {
          const msg = parseFileFail(frame.payload);
          const sender = this.activeSenderFor(msg.fileId);
          if (sender !== null) {
            sender.handleFileFail(msg);
            break;
          }
          // FILE_FAIL flows both ways: the peer's sender may abort (e.g. a
          // local read error) while our receiver is mid-file. Stop the
          // receiver quietly, then record the real failure in the store.
          const receiver = this.receivers.get(msg.fileId);
          if (receiver !== undefined) {
            receiver.handlePeerCancel(); // no frame echoed back
            useSessionStore.getState().updateTransfer(msg.fileId, {
              status: 'failed',
              error: msg.error,
              bps: 0,
            });
            break;
          }
          console.warn('[TransferSession] FILE_FAIL for unknown fileId:', msg.fileId);
          break;
        }
        case FrameType.FILE_DONE: {
          const msg = parseFileDone(frame.payload);
          const receiver = this.receivers.get(msg.fileId);
          if (receiver === undefined) {
            console.warn('[TransferSession] FILE_DONE for unknown fileId:', msg.fileId);
            break;
          }
          this.enqueueOnChain(msg.fileId, () => receiver.handleFileDone(msg));
          break;
        }
        case FrameType.CANCEL: {
          const msg = parseCancel(frame.payload);
          const sender = this.activeSenderFor(msg.fileId);
          if (sender !== null) {
            sender.handlePeerCancel();
            break;
          }
          const receiver = this.receivers.get(msg.fileId);
          if (receiver !== undefined) {
            receiver.handlePeerCancel();
            break;
          }
          console.warn('[TransferSession] CANCEL for unknown fileId:', msg.fileId);
          break;
        }
        case FrameType.PING:
          this.sink.sendFrame(encodeFrame(FrameType.PONG, Buffer.alloc(0)));
          break;
        case FrameType.PONG:
          break; // keepalive answered; lastInboundAt is already updated
        case FrameType.BYE:
          this.close(false);
          break;
        default:
          // HELLO / HELLO_ACK after the handshake, or anything unexpected.
          console.warn('[TransferSession] ignoring unexpected frame type:', frame.type);
          break;
      }
    } catch (err) {
      if (err instanceof FramingError) {
        console.warn('[TransferSession] malformed frame, destroying:', err.message);
        this.shutdown(false, `framing error: ${err.message}`);
        return;
      }
      // ProtocolError and friends: bad payload on an otherwise intact stream.
      console.warn('[TransferSession] ignoring malformed frame payload:', err);
    }
  }

  // -------------------------------------------------------------------------
  // Receive side
  // -------------------------------------------------------------------------

  private handleOffer(offer: OfferMessage): void {
    if (this.receivers.has(offer.fileId)) {
      console.warn('[TransferSession] duplicate OFFER ignored:', offer.fileId);
      return;
    }
    const receiver = new FileReceiver(this.sink, offer, this.receiverEvents);
    this.receivers.set(offer.fileId, receiver);
    useSessionStore.getState().upsertTransfer({
      fileId: offer.fileId,
      name: offer.name,
      size: offer.size,
      direction: 'receive',
      status: 'pending',
      bytesTransferred: 0,
      bps: 0,
      startedAt: Date.now(),
    });
    // start() heads the file's chain, so chunks are handled only after the
    // resume offset is known and OFFER_ACK has been sent.
    this.chunkChains.set(
      offer.fileId,
      receiver
        .start()
        .then(() => {
          this.markActiveIfPending(offer.fileId);
        })
        .catch(err => {
          console.warn('[TransferSession] receiver start failed:', err);
        }),
    );
  }

  private routeChunk(meta: ChunkMeta, data: Buffer): void {
    const receiver = this.receivers.get(meta.fileId);
    if (receiver === undefined) {
      console.warn('[TransferSession] CHUNK for unknown fileId:', meta.fileId);
      return;
    }
    this.enqueueOnChain(meta.fileId, () => receiver.handleChunk(meta, data));
  }

  /**
   * Serializes async receiver work per file: TCP delivers frames in order
   * and disk appends must happen in that same order, so every chunk / done
   * handler is chained onto the file's pending promise.
   */
  private enqueueOnChain(fileId: string, task: () => Promise<void>): void {
    const chain = this.chunkChains.get(fileId) ?? Promise.resolve();
    const next = chain.then(task).catch(err => {
      console.warn('[TransferSession] receiver task failed:', err);
    });
    this.chunkChains.set(fileId, next);
  }

  private dropReceiver(fileId: string): void {
    this.receivers.delete(fileId);
    this.chunkChains.delete(fileId);
  }

  // -------------------------------------------------------------------------
  // Send side
  // -------------------------------------------------------------------------

  private activeSenderFor(fileId: string): FileSender | null {
    return this.activeSender !== null && this.activeSender.fileId === fileId
      ? this.activeSender
      : null;
  }

  private startNextSend(): void {
    if (this.closed || this.activeSender !== null) {
      return;
    }
    const next = this.sendQueue.shift();
    if (next === undefined) {
      return;
    }
    const sender = new FileSender(
      this.sink,
      next.file,
      next.fileId,
      this.senderEvents,
    );
    this.activeSender = sender;
    sender.start();
  }

  private senderFinished(fileId: string): void {
    if (this.activeSender !== null && this.activeSender.fileId === fileId) {
      this.activeSender = null;
    }
    this.startNextSend();
  }

  // -------------------------------------------------------------------------
  // Store helpers, timers, teardown
  // -------------------------------------------------------------------------

  private markActiveIfPending(fileId: string): void {
    const store = useSessionStore.getState();
    const transfer = store.transfers[fileId];
    if (transfer !== undefined && transfer.status === 'pending') {
      store.updateTransfer(fileId, { status: 'active' });
    }
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
    }
    this.idleTimer = setTimeout(() => {
      console.warn('[TransferSession] idle timeout, destroying socket');
      this.shutdown(false, 'idle timeout');
    }, IDLE_TIMEOUT_MS);
  }

  private shutdown(graceful: boolean, reason: string | null): void {
    if (this.closed) {
      return;
    }
    this.closed = true;

    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }

    // Snapshot which transfers were still in flight BEFORE stopping them,
    // then force those to 'failed' — the state machines report 'cancelled'
    // on their own, and 'failed: connection closed' is the truthful status.
    const transfers = useSessionStore.getState().transfers;
    const inFlight: string[] = [];
    const collect = (fileId: string): void => {
      const transfer = transfers[fileId];
      if (transfer !== undefined && !TERMINAL_STATUSES.has(transfer.status)) {
        inFlight.push(fileId);
      }
    };
    if (this.activeSender !== null) {
      collect(this.activeSender.fileId);
    }
    for (const queued of this.sendQueue) {
      collect(queued.fileId);
    }
    for (const fileId of this.receivers.keys()) {
      collect(fileId);
    }

    const sender = this.activeSender;
    this.activeSender = null;
    this.sendQueue.length = 0;
    sender?.handlePeerCancel(); // stops the read pump; sends no frames
    for (const receiver of this.receivers.values()) {
      receiver.handlePeerCancel(); // keeps the .part for future resume
    }
    this.receivers.clear();
    this.chunkChains.clear();

    const store = useSessionStore.getState();
    for (const fileId of inFlight) {
      store.updateTransfer(fileId, {
        status: 'failed',
        error: CONNECTION_CLOSED,
        bps: 0,
      });
    }
    if (reason !== null) {
      store.setError(reason);
    }

    if (graceful) {
      try {
        this.socket.write(
          encodeFrame(FrameType.BYE, Buffer.alloc(0)),
          undefined,
          err => {
            if (err) {
              console.warn('[TransferSession] BYE write failed:', err.message);
            }
          },
        );
      } catch (err) {
        console.warn('[TransferSession] BYE write threw:', err);
      }
      this.byeTimer = setTimeout(() => this.destroySocket(), BYE_FLUSH_MS);
    } else {
      this.destroySocket();
    }

    this.onClosed(reason);
  }

  private destroySocket(): void {
    if (this.byeTimer !== null) {
      clearTimeout(this.byeTimer);
      this.byeTimer = null;
    }
    try {
      this.socket.destroy();
    } catch (err) {
      console.warn('[TransferSession] socket destroy failed:', err);
    }
  }
}
