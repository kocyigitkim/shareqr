/**
 * SessionManager — app-wide singleton bridging the screens to the network
 * layer. Hosts the TCP server (QR side), connects as guest (scanner side),
 * performs the HELLO / HELLO_ACK handshake on both sides, and hands
 * authenticated sockets to TransferSession. The only class screens talk to.
 */

import { Buffer } from 'buffer';
import TcpSocket from 'react-native-tcp-socket';

import {
  CONNECT_TIMEOUT_MS,
  FrameType,
  HANDSHAKE_TIMEOUT_MS,
  PROTOCOL_VERSION,
  QR_VERSION,
  TCP_FALLBACK_PORTS,
  TCP_PORT,
  TOKEN_TTL_MS,
} from '../constants';
import { encodeJsonFrame, FrameParser } from '../protocol/framing';
import { parseHello, parseHelloAck } from '../protocol/messages';
import type {
  DiscoverAckMessage,
  Frame,
  HelloAckMessage,
  HelloMessage,
  HostInfo,
  PickedFile,
  QrPayload,
} from '../protocol/types';
import { getDeviceName, getWifiIpAddress } from '../services/network';
import { generateToken, safeEqual } from '../services/token';
import { useSessionStore } from '../store/useSessionStore';
import { TransferSession } from './TransferSession';

/** Bind on all interfaces; peers dial the WiFi IP from the QR payload. */
const LISTEN_HOST = '0.0.0.0';

/** Highest valid TCP port number (protocol-defined, not app config). */
const MAX_TCP_PORT = 65535;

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

/** Runtime-validates a scanned QR payload before dialing it. */
function validateQrPayload(payload: QrPayload): void {
  // Scanned data arrives from outside the type system: re-check every field.
  const candidate: Partial<Record<keyof QrPayload, unknown>> = payload;
  const valid =
    typeof candidate === 'object' &&
    candidate !== null &&
    candidate.v === QR_VERSION &&
    typeof candidate.ip === 'string' &&
    candidate.ip.length > 0 &&
    typeof candidate.port === 'number' &&
    Number.isInteger(candidate.port) &&
    candidate.port > 0 &&
    candidate.port <= MAX_TCP_PORT &&
    typeof candidate.token === 'string' &&
    candidate.token.length > 0 &&
    typeof candidate.name === 'string';
  if (!valid) {
    throw new Error('Geçersiz QR kodu');
  }
}

export class SessionManager {
  static readonly shared: SessionManager = new SessionManager();

  private server: TcpSocket.Server | null = null;
  private session: TransferSession | null = null;
  private hostToken: string | null = null;
  /** Epoch ms after which hostToken rejects new pairings. */
  private tokenExpiresAt = 0;
  private hosting = false;
  private listeningPort: number = TCP_PORT;
  /** Bumped by disconnect()/each new operation to invalidate stale async work. */
  private generation = 0;
  /** Aborts an in-flight guest handshake when disconnect() is called. */
  private abortHandshake: (() => void) | null = null;

  private constructor() {}

  /**
   * Starts the TCP server (TCP_PORT, then fallbacks), generates the pairing
   * token and publishes hostInfo + mode 'hosting' to the store.
   */
  async startHosting(): Promise<HostInfo> {
    this.disconnect();
    const generation = this.generation;
    const store = useSessionStore.getState();
    try {
      const ip = await getWifiIpAddress();
      if (ip === null) {
        throw new Error('WiFi bağlantısı yok');
      }
      if (generation !== this.generation) {
        throw new Error('Barındırma iptal edildi');
      }
      const { server, port } = await this.listenOnFirstFreePort();
      if (generation !== this.generation) {
        // disconnect() raced us while binding; give the port back.
        try {
          server.close();
        } catch (err) {
          console.warn('[SessionManager] stale server close failed:', err);
        }
        throw new Error('Barındırma iptal edildi');
      }
      const token = generateToken();
      const expiresAt = Date.now() + TOKEN_TTL_MS;
      const name = getDeviceName();
      this.server = server;
      this.hostToken = token;
      this.tokenExpiresAt = expiresAt;
      this.hosting = true;
      this.listeningPort = port;
      const hostInfo: HostInfo = { ip, port, token, name, expiresAt };
      store.setHostInfo(hostInfo);
      store.setMode('hosting');
      return hostInfo;
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      console.warn('[SessionManager] startHosting failed:', error.message);
      if (generation === this.generation) {
        store.setError(error.message);
      }
      throw error;
    }
  }

  /**
   * Connects to a scanned host, sends HELLO and waits for HELLO_ACK.
   * Resolves once authenticated (mode 'connected'); rejects on invalid
   * payload, refusal, socket error or CONNECT_TIMEOUT_MS.
   */
  async connectToHost(payload: QrPayload): Promise<void> {
    this.disconnect();
    const generation = this.generation;
    const store = useSessionStore.getState();
    store.setMode('connecting');
    try {
      validateQrPayload(payload);
      const peerName = await this.connectAndHandshake(payload);
      if (generation !== this.generation) {
        // disconnect() raced us; the session was already torn down there.
        throw new Error('Bağlantı iptal edildi');
      }
      store.setPeerName(peerName);
      store.setMode('connected');
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      console.warn('[SessionManager] connectToHost failed:', error.message);
      if (generation === this.generation) {
        store.setMode('idle');
        store.setError(error.message);
      }
      throw error;
    }
  }

  /**
   * Issues a fresh token + expiry on the already-running host server so a new
   * QR can be shown without tearing down the listener. No-op (returns null)
   * when not currently hosting.
   */
  refreshToken(): HostInfo | null {
    if (!this.hosting || this.server === null) {
      console.warn('[SessionManager] refreshToken: not hosting');
      return null;
    }
    const store = useSessionStore.getState();
    const current = store.hostInfo;
    if (current === null) {
      return null;
    }
    const token = generateToken();
    const expiresAt = Date.now() + TOKEN_TTL_MS;
    this.hostToken = token;
    this.tokenExpiresAt = expiresAt;
    const hostInfo: HostInfo = { ...current, token, expiresAt };
    store.setHostInfo(hostInfo);
    return hostInfo;
  }

  /** Delegates to the live session; warns and no-ops when there is none. */
  sendFiles(files: PickedFile[]): void {
    if (this.session === null) {
      console.warn('[SessionManager] sendFiles: no active session');
      return;
    }
    this.session.sendFiles(files);
  }

  /** Delegates to the live session; warns and no-ops when there is none. */
  cancelTransfer(fileId: string): void {
    if (this.session === null) {
      console.warn('[SessionManager] cancelTransfer: no active session');
      return;
    }
    this.session.cancelTransfer(fileId);
  }

  /** Pauses the active outgoing transfer. */
  pauseTransfer(fileId: string): void {
    this.session?.pauseTransfer(fileId);
  }

  /** Resumes a paused outgoing transfer. */
  resumeTransfer(fileId: string): void {
    this.session?.resumeTransfer(fileId);
  }

  /** Full stop: aborts handshakes, closes session + server, resets store. */
  disconnect(): void {
    this.generation += 1;
    if (this.abortHandshake !== null) {
      const abort = this.abortHandshake;
      this.abortHandshake = null;
      abort();
    }
    const session = this.session;
    this.session = null; // cleared first so onClosed identity check no-ops
    if (session !== null) {
      session.close(true);
    }
    const server = this.server;
    this.server = null;
    this.hosting = false;
    this.hostToken = null;
    if (server !== null) {
      try {
        server.close();
      } catch (err) {
        console.warn('[SessionManager] server close failed:', err);
      }
    }
    useSessionStore.getState().resetSession();
  }

  // -------------------------------------------------------------------------
  // Host side
  // -------------------------------------------------------------------------

  private listenOnFirstFreePort(): Promise<{
    server: TcpSocket.Server;
    port: number;
  }> {
    const ports: number[] = [TCP_PORT, ...TCP_FALLBACK_PORTS];
    return new Promise((resolve, reject) => {
      const tryPort = (index: number): void => {
        if (index >= ports.length) {
          reject(new Error('Kullanılabilir TCP portu bulunamadı'));
          return;
        }
        const port = ports[index];
        const server = TcpSocket.createServer(socket =>
          this.handleIncomingSocket(socket),
        );
        const onListenError = (err: Error): void => {
          // EADDRINUSE (or any bind failure): move on to the next candidate.
          console.warn(
            `[SessionManager] listen failed on port ${port}:`,
            err.message,
          );
          try {
            server.close();
          } catch (closeErr) {
            console.warn('[SessionManager] unbound server close failed:', closeErr);
          }
          tryPort(index + 1);
        };
        server.on('error', onListenError);
        server.listen({ port, host: LISTEN_HOST, reuseAddress: true }, () => {
          server.off('error', onListenError);
          server.on('error', err => {
            console.warn('[SessionManager] server error:', err.message);
            useSessionStore.getState().setError(`server error: ${err.message}`);
          });
          resolve({ server, port });
        });
      };
      tryPort(0);
    });
  }

  /**
   * Guards a fresh inbound socket until it authenticates: only a valid HELLO
   * (right token, right protocol version, no peer already connected) within
   * HANDSHAKE_TIMEOUT_MS is accepted; everything else is rejected/destroyed.
   */
  private handleIncomingSocket(socket: TcpSocket.Socket): void {
    if (!this.hosting) {
      socket.destroy();
      return;
    }
    const parser = new FrameParser();
    let settled = false;

    const cleanup = (): void => {
      settled = true;
      clearTimeout(handshakeTimer);
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('close', onClose);
    };

    const destroyQuietly = (why: string): void => {
      if (settled) {
        return;
      }
      cleanup();
      console.warn('[SessionManager] dropping connection:', why);
      socket.destroy();
    };

    const rejectWithAck = (error: string): void => {
      if (settled) {
        return;
      }
      cleanup();
      console.warn('[SessionManager] rejecting connection:', error);
      const ack: HelloAckMessage = { ok: false, error };
      try {
        socket.write(encodeJsonFrame(FrameType.HELLO_ACK, ack), undefined, err => {
          if (err) {
            console.warn('[SessionManager] reject ack write failed:', err.message);
          }
          socket.destroy();
        });
      } catch (err) {
        console.warn('[SessionManager] reject ack write threw:', err);
        socket.destroy();
      }
    };

    const onData = (raw: string | Uint8Array): void => {
      if (settled) {
        return;
      }
      let frames: Frame[];
      try {
        frames = parser.push(toBuffer(raw));
      } catch (err) {
        destroyQuietly(
          `framing error: ${err instanceof Error ? err.message : String(err)}`,
        );
        return;
      }
      if (frames.length === 0) {
        return; // partial frame; keep waiting within the handshake timeout
      }
      const [first, ...rest] = frames;
      // Lightweight discovery probe: respond with device name + port and close.
      if (first.type === FrameType.DISCOVER) {
        cleanup();
        const ack: DiscoverAckMessage = {
          name: getDeviceName(),
          port: this.listeningPort,
        };
        try {
          socket.write(
            encodeJsonFrame(FrameType.DISCOVER_ACK, ack),
            undefined,
            () => { socket.destroy(); },
          );
        } catch {
          socket.destroy();
        }
        return;
      }
      if (first.type !== FrameType.HELLO) {
        destroyQuietly('first frame is not HELLO');
        return;
      }
      let hello: HelloMessage;
      try {
        hello = parseHello(first.payload);
      } catch {
        rejectWithAck('Geçersiz HELLO');
        return;
      }
      if (hello.protocolVersion !== PROTOCOL_VERSION) {
        rejectWithAck('Protokol sürümü uyumsuz');
        return;
      }
      if (this.hostToken === null || !safeEqual(hello.token, this.hostToken)) {
        rejectWithAck('Geçersiz eşleşme kodu');
        return;
      }
      if (Date.now() > this.tokenExpiresAt) {
        // Token matched but the QR has expired: the peer must rescan a fresh
        // code. An established session is never affected — this only gates the
        // handshake for NEW pairings.
        rejectWithAck('QR kodunun süresi doldu');
        return;
      }
      if (this.session !== null) {
        rejectWithAck('Başka bir cihaz zaten bağlı');
        return;
      }
      // Authenticated. Ack, then hand the socket (plus any frames that came
      // coalesced with the HELLO) over to a TransferSession.
      cleanup();
      const ack: HelloAckMessage = { ok: true, name: getDeviceName() };
      try {
        socket.write(encodeJsonFrame(FrameType.HELLO_ACK, ack), undefined, err => {
          if (err) {
            console.warn('[SessionManager] HELLO_ACK write failed:', err.message);
          }
        });
      } catch (err) {
        console.warn('[SessionManager] HELLO_ACK write threw:', err);
        socket.destroy();
        return;
      }
      this.adoptSession(socket, hello.name, parser, rest);
      const store = useSessionStore.getState();
      store.setPeerName(hello.name);
      store.setMode('connected');
    };

    const onError = (err: Error): void => {
      destroyQuietly(`socket error during handshake: ${err.message}`);
    };

    const onClose = (): void => {
      destroyQuietly('socket closed during handshake');
    };

    const handshakeTimer = setTimeout(
      () => destroyQuietly('handshake timeout'),
      HANDSHAKE_TIMEOUT_MS,
    );

    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('close', onClose);
  }

  // -------------------------------------------------------------------------
  // Guest side
  // -------------------------------------------------------------------------

  private connectAndHandshake(payload: QrPayload): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const parser = new FrameParser();
      let settled = false;

      const finish = (): void => {
        settled = true;
        clearTimeout(connectTimer);
        this.abortHandshake = null;
        socket.off('data', onData);
        socket.off('error', onError);
        socket.off('close', onClose);
      };

      const fail = (error: Error): void => {
        if (settled) {
          return;
        }
        finish();
        socket.destroy();
        reject(error);
      };

      const onData = (raw: string | Uint8Array): void => {
        if (settled) {
          return;
        }
        let frames: Frame[];
        try {
          frames = parser.push(toBuffer(raw));
        } catch (err) {
          fail(
            new Error(
              `framing error: ${err instanceof Error ? err.message : String(err)}`,
            ),
          );
          return;
        }
        if (frames.length === 0) {
          return; // partial frame; keep waiting within the connect timeout
        }
        const [first, ...rest] = frames;
        if (first.type !== FrameType.HELLO_ACK) {
          fail(new Error('Beklenmeyen sunucu yanıtı'));
          return;
        }
        let ack: HelloAckMessage;
        try {
          ack = parseHelloAck(first.payload);
        } catch (err) {
          fail(
            new Error(
              `Geçersiz HELLO_ACK: ${err instanceof Error ? err.message : String(err)}`,
            ),
          );
          return;
        }
        if (!ack.ok) {
          fail(new Error(ack.error ?? 'Bağlantı reddedildi'));
          return;
        }
        // Authenticated. Reuse the SAME parser (and the frames that arrived
        // coalesced with HELLO_ACK) inside the TransferSession so nothing on
        // the wire is lost between handshake and session.
        finish();
        const peerName = ack.name ?? '';
        this.adoptSession(socket, peerName, parser, rest);
        resolve(peerName);
      };

      const onError = (err: Error): void => {
        fail(new Error(`Bağlantı hatası: ${err.message}`));
      };

      const onClose = (): void => {
        fail(new Error('Bağlantı kapandı'));
      };

      // Manual timeout: the lib's own timeout option only covers idle time,
      // not the TCP connect + handshake round-trip we care about here.
      const connectTimer = setTimeout(
        () => fail(new Error('Bağlantı zaman aşımına uğradı')),
        CONNECT_TIMEOUT_MS,
      );

      const socket = TcpSocket.createConnection(
        { host: payload.ip, port: payload.port },
        () => {
          if (settled) {
            return;
          }
          const hello: HelloMessage = {
            token: payload.token,
            name: getDeviceName(),
            protocolVersion: PROTOCOL_VERSION,
          };
          try {
            socket.write(encodeJsonFrame(FrameType.HELLO, hello), undefined, err => {
              if (err) {
                fail(new Error(`HELLO gönderilemedi: ${err.message}`));
              }
            });
          } catch (err) {
            fail(
              new Error(
                `HELLO gönderilemedi: ${err instanceof Error ? err.message : String(err)}`,
              ),
            );
          }
        },
      );

      socket.on('data', onData);
      socket.on('error', onError);
      socket.on('close', onClose);

      this.abortHandshake = () => fail(new Error('Bağlantı iptal edildi'));
    });
  }

  // -------------------------------------------------------------------------
  // Shared
  // -------------------------------------------------------------------------

  private adoptSession(
    socket: TcpSocket.Socket,
    peerName: string,
    parser: FrameParser,
    bufferedFrames: Frame[],
  ): void {
    const session: TransferSession = new TransferSession(
      socket,
      peerName,
      reason => this.handleSessionClosed(session, reason),
      { parser, bufferedFrames },
    );
    this.session = session;
  }

  private handleSessionClosed(
    session: TransferSession,
    _reason: string | null,
  ): void {
    if (this.session !== session) {
      return; // stale: already replaced or torn down by disconnect()
    }
    this.session = null;
    const store = useSessionStore.getState();
    store.setPeerName(null);
    if (this.hosting && this.server !== null) {
      // Host keeps listening with the same QR/token so a peer can re-pair.
      store.setMode('hosting');
    } else {
      store.setMode('idle');
    }
  }
}
