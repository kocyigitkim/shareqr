# ShareQR — P2P LAN File Transfer (React Native)

## Overview

Two devices on the same WiFi network pair via QR code and exchange files over a raw TCP socket.

- **Host** device starts a TCP server, shows a QR code containing `{v, name, ip, port, token}`.
- **Guest** device scans the QR, opens a TCP client connection, authenticates with the token.
- After handshake the session is **symmetric**: either side can send files.
- Large-file support: streaming chunked transfer (no full-file buffering), offset-based resume, windowed flow control, size verification.

## Tech stack

- React Native (bare, TypeScript), New Architecture default template.
- `react-native-tcp-socket` — TCP server/client. Delivers `Buffer` on `data` events.
- `react-native-fs` — chunked file read/write (`read(path, len, pos, 'base64')`, `appendFile(path, b64, 'base64')`).
- `react-native-vision-camera` — QR scanning (`useCodeScanner`).
- `react-native-qrcode-svg` + `react-native-svg` — QR rendering.
- `@react-native-community/netinfo` — WiFi IP discovery.
- `@react-native-documents/picker` — file picking.
- `react-native-get-random-values` — secure token generation.
- `@sayem314/react-native-keep-awake` — keep screen awake during transfer.
- `zustand` — state store.
- `@react-navigation/native` + `@react-navigation/native-stack` (+ `react-native-screens`, `react-native-safe-area-context`).
- `buffer` (already a transitive dep of tcp-socket; import explicitly).

## Wire protocol

All traffic is a stream of **frames**:

```
[4-byte BE uint32: payloadLength] [1-byte type] [payload: payloadLength bytes]
```

`payloadLength` counts ONLY the payload (not the type byte). Max frame payload: `MAX_FRAME_SIZE` (1 MiB) — parser must destroy the connection on violation (protects against garbage/attack).

### Frame types (1 byte)

| Type | Value | Payload | Direction |
|---|---|---|---|
| HELLO | 0x01 | JSON `{token, name, protocolVersion}` | guest→host |
| HELLO_ACK | 0x02 | JSON `{ok, name?, error?}` | host→guest |
| OFFER | 0x10 | JSON `{fileId, name, size, mime?}` | sender→receiver |
| OFFER_ACK | 0x11 | JSON `{fileId, accept, resumeOffset}` | receiver→sender |
| CHUNK | 0x20 | `[4-byte BE metaLen][meta JSON {fileId, offset}][raw bytes]` | sender→receiver |
| CHUNK_ACK | 0x21 | JSON `{fileId, receivedBytes}` | receiver→sender |
| FILE_DONE | 0x30 | JSON `{fileId, size}` | sender→receiver |
| FILE_OK | 0x31 | JSON `{fileId}` | receiver→sender |
| FILE_FAIL | 0x32 | JSON `{fileId, error}` | either |
| CANCEL | 0x40 | JSON `{fileId}` | either |
| PING | 0x50 | empty | either |
| PONG | 0x51 | empty | either |
| BYE | 0x60 | empty | either |

All JSON payloads are UTF-8.

### Handshake

1. Guest connects, sends `HELLO {token, name, protocolVersion: 1}`.
2. Host validates the token. On success → `HELLO_ACK {ok: true, name: hostName}`; on failure → `HELLO_ACK {ok: false, error}` then destroy socket.
3. Host accepts only ONE authenticated peer at a time; additional connections are rejected with `HELLO_ACK {ok:false}`.
4. Any frame other than HELLO before authentication → destroy socket.
5. Handshake timeout: if no valid HELLO within `HANDSHAKE_TIMEOUT_MS`, host destroys the socket.

### File transfer (per file, sequential per direction)

1. Sender: `OFFER {fileId (uuid-ish string), name, size}`.
2. Receiver checks its partial-file dir for `<fileId>.part`; replies `OFFER_ACK {fileId, accept: true, resumeOffset: <existing .part size or 0>}`. Auto-accept in v1 (session is already trusted via QR+token).
3. Sender reads from `resumeOffset`, sends `CHUNK` frames of `CHUNK_SIZE` (256 KiB) sequentially.
4. **Flow control:** sender keeps at most `SEND_WINDOW` (4) chunks unacknowledged. Receiver sends `CHUNK_ACK {fileId, receivedBytes}` after appending each chunk. Sender resumes when window frees. This bounds memory and adapts to receiver disk speed.
5. Receiver validates chunk `offset === bytesWritten` (its current .part size); mismatch → `FILE_FAIL` + cancel file.
6. After last chunk: sender sends `FILE_DONE {fileId, size}`. Receiver verifies written bytes === size, renames `<fileId>.part` → final unique filename in the received-files dir, replies `FILE_OK`. On mismatch → `FILE_FAIL`.
7. `CANCEL {fileId}` at any time aborts the file; receiver keeps the `.part` for future resume.
8. Sending multiple files: queue in the sender, one file at a time.
9. If the socket drops mid-transfer: receiver keeps `.part`. On re-pair and re-offer of the same file, sender must reuse a **deterministic fileId** = `fnv1a32(name + ':' + size)` hex — so resume works across sessions.

### Keepalive & teardown

- Every `PING_INTERVAL_MS` (10s) of idle, either side may send PING; peer replies PONG. No frames for `IDLE_TIMEOUT_MS` (30s) → consider dead, destroy.
- Graceful close: send BYE, then destroy after flush.

## Filesystem layout (receiver)

- Partial: `${DocumentDirectoryPath}/shareqr/partial/<fileId>.part`
- Complete: `${DocumentDirectoryPath}/shareqr/received/<uniqueName>` (dedupe: `name.ext`, `name (1).ext`, ...)
- iOS Info.plist gets `UIFileSharingEnabled` + `LSSupportsOpeningDocumentsInPlace` so received files are visible in the Files app.
- Android: also expose `ExternalDirectoryPath` copy? No — v1 keeps DocumentDirectoryPath; README documents access. Android dir: use `RNFS.DocumentDirectoryPath` (app-private) — files are shared onward via the platform share sheet later (out of scope v1).

## QR payload

JSON string: `{"v":1,"ip":"192.168.1.23","port":47775,"token":"<32 hex chars>","name":"iPhone"}`.
Scanner must validate shape + version before connecting.

## Module map (all under `src/`)

Contract-first: `src/constants.ts` and `src/protocol/types.ts` are FIXED (already written). Every module imports from them. NO module redefines constants or message shapes.

1. `protocol/framing.ts`
   - `encodeFrame(type: FrameType, payload: Buffer): Buffer`
   - `encodeJsonFrame(type: FrameType, obj: object): Buffer`
   - `encodeChunkFrame(meta: ChunkMeta, data: Buffer): Buffer`
   - `decodeChunkPayload(payload: Buffer): { meta: ChunkMeta; data: Buffer }`
   - `class FrameParser { push(data: Buffer): Frame[]; }` — incremental, handles partial/coalesced TCP segments; throws `FramingError` on oversize/malformed.
2. `protocol/messages.ts` — typed builders + runtime validators (`parseHello`, `parseOffer`, ... each returns typed object or throws `ProtocolError`).
3. `services/token.ts` — `generateToken(): string` (16 random bytes → 32 hex, via getRandomValues), `generateFileId(name, size)` (fnv1a32 hex), `safeEqual(a, b)`.
4. `services/network.ts` — `getWifiIpAddress(): Promise<string | null>` via NetInfo (`state.type === 'wifi'`, `details.ipAddress`), plus `getDeviceName()` (Platform-based fallback: 'iPhone'/'Android').
5. `services/filesystem.ts` — ensure dirs, `partialPathFor(fileId)`, `getPartialSize(fileId): Promise<number>`, `finalizePartial(fileId, name): Promise<string>` (unique-name rename), `readChunk(path, offset, length): Promise<Buffer>`, `appendChunk(path, data: Buffer): Promise<void>`, `listReceivedFiles()`.
6. `transfer/FileSender.ts` — `class FileSender`: takes a `FrameSink` (`{ sendFrame(buf: Buffer): void }`) + file info; implements OFFER → windowed CHUNK loop (async read-ahead respecting SEND_WINDOW) → FILE_DONE; handles OFFER_ACK/CHUNK_ACK/FILE_OK/FILE_FAIL/CANCEL inputs via methods; emits progress callbacks `{bytesSent, totalBytes, bps}`; cancellable.
7. `transfer/FileReceiver.ts` — `class FileReceiver`: handles OFFER → OFFER_ACK(resumeOffset) → sequential CHUNK validation+append → CHUNK_ACK → FILE_DONE verify+finalize → FILE_OK; emits progress; cancellable.
8. `session/TransferSession.ts` — wraps one authenticated socket. Owns FrameParser, dispatches frames to FileSender/FileReceiver maps, send queue (one active outgoing file at a time), ping/idle timers, `sendFiles(files: PickedFile[])`, `cancelTransfer(fileId)`, `close()`. Emits events to the store via callbacks (`onPeerConnected`, `onTransferUpdate`, `onClosed`, ...). Handles both host-side (server socket) and guest-side (client socket) identically post-handshake.
9. `session/SessionManager.ts` — singleton. `startHosting(): Promise<HostInfo>` (create server on TCP_PORT with fallback ports, generate token, build QR payload), `connectToHost(qr: QrPayload): Promise<void>` (client connect + HELLO + await HELLO_ACK with timeout), `stop()`. Bridges to `useSessionStore`.
10. `store/useSessionStore.ts` — zustand store: `mode: 'idle'|'hosting'|'connecting'|'connected'`, `hostInfo`, `peerName`, `transfers: Record<fileId, TransferState>`, `receivedFiles`, `error`; actions used by SessionManager and screens.
11. `screens/HomeScreen.tsx` — two buttons: "Host (QR göster)" / "Bağlan (QR tara)"; navigates.
12. `screens/HostScreen.tsx` — starts hosting on mount, shows QR (qrcode-svg) + IP/port + waiting state; navigates to Session on peer connect; stops hosting on unmount if unconnected.
13. `screens/ScanScreen.tsx` — vision-camera `useCodeScanner(['qr'])`, camera permission flow, parse+validate payload, connect via SessionManager, navigate to Session on success; error toast on failure.
14. `screens/SessionScreen.tsx` — connected peer header, "Dosya Seç & Gönder" (document picker, multi-select, `keepLocalCopy` not needed — use fileCopyUri/uri), transfer list (both directions) with progress bars + speed + cancel, received files list, disconnect button. KeepAwake active here.
15. `components/` — `TransferRow.tsx` (name, size, progress %, MB/s, status, cancel button), `Button.tsx`, `EmptyState.tsx`.
16. `navigation/index.tsx` — native-stack: Home, Host, Scan, Session.
17. `App.tsx` — NavigationContainer + gesture root + safe area.

## Module public APIs (FIXED contracts — implement exactly these signatures)

```ts
// transfer/FileSender.ts + transfer/FileReceiver.ts share:
export type FrameSink = { sendFrame(frame: Buffer): void };

// transfer/FileSender.ts
export interface SenderEvents {
  onProgress(fileId: string, bytesSent: number, bps: number): void;
  onDone(fileId: string): void;
  onFailed(fileId: string, error: string): void;
  onCancelled(fileId: string): void;
}
export class FileSender {
  readonly fileId: string;
  constructor(sink: FrameSink, file: PickedFile, fileId: string, events: SenderEvents);
  start(): void;                              // sends OFFER
  handleOfferAck(msg: OfferAckMessage): void; // begins windowed chunk loop from resumeOffset
  handleChunkAck(msg: ChunkAckMessage): void;
  handleFileOk(msg: FileOkMessage): void;
  handleFileFail(msg: FileFailMessage): void;
  handlePeerCancel(): void;                   // peer sent CANCEL
  cancel(): void;                             // local user cancel → sends CANCEL frame
}

// transfer/FileReceiver.ts
export interface ReceiverEvents {
  onProgress(fileId: string, bytesReceived: number, bps: number): void;
  onCompleted(fileId: string, savedPath: string, name: string, size: number): void;
  onFailed(fileId: string, error: string): void;
  onCancelled(fileId: string): void;
}
export class FileReceiver {
  readonly fileId: string;
  readonly name: string;
  readonly size: number;
  constructor(sink: FrameSink, offer: OfferMessage, events: ReceiverEvents);
  start(): Promise<void>;                     // stat .part, send OFFER_ACK{resumeOffset}
  handleChunk(meta: ChunkMeta, data: Buffer): Promise<void>; // validate offset, append, CHUNK_ACK
  handleFileDone(msg: FileDoneMessage): Promise<void>;       // verify size, finalize, FILE_OK
  handlePeerCancel(): void;
  cancel(): void;                             // local cancel → sends CANCEL frame, keeps .part
}

// session/TransferSession.ts — owns one authenticated socket (host or guest side).
// MAY import the zustand store (writes transfer/peer state directly).
// Must serialize async CHUNK handling per file (promise chain) — TCP is ordered, disk appends must be too.
export class TransferSession {
  constructor(socket: TcpSocket, peerName: string, onClosed: (reason: string | null) => void);
  sendFiles(files: PickedFile[]): void;       // enqueue; one active outgoing file at a time
  cancelTransfer(fileId: string): void;       // works for either direction
  close(graceful?: boolean): void;            // graceful → send BYE first
}

// session/SessionManager.ts — singleton, the only thing screens talk to.
export class SessionManager {
  static readonly shared: SessionManager;
  startHosting(): Promise<HostInfo>;          // server + token + QR info; store.mode='hosting'
  connectToHost(payload: QrPayload): Promise<void>; // connect+HELLO; resolves on HELLO_ACK ok
  sendFiles(files: PickedFile[]): void;
  cancelTransfer(fileId: string): void;
  disconnect(): void;                         // stop server/close session; store.resetSession()
}

// store/useSessionStore.ts (zustand)
export type SessionMode = 'idle' | 'hosting' | 'connecting' | 'connected';
export interface SessionStoreState {
  mode: SessionMode;
  hostInfo: HostInfo | null;
  peerName: string | null;
  transfers: Record<string, TransferState>;
  receivedFiles: ReceivedFileInfo[];
  lastError: string | null;
  setMode(mode: SessionMode): void;
  setHostInfo(info: HostInfo | null): void;
  setPeerName(name: string | null): void;
  upsertTransfer(t: TransferState): void;
  updateTransfer(fileId: string, patch: Partial<TransferState>): void;
  addReceivedFile(f: ReceivedFileInfo): void;
  setError(msg: string | null): void;
  resetSession(): void;                       // → idle; clears transfers/peer/host; KEEPS receivedFiles
}
export const useSessionStore: UseBoundStore<StoreApi<SessionStoreState>>;

// services/filesystem.ts
export function ensureDirs(): Promise<void>;
export function partialPathFor(fileId: string): string;
export function getPartialSize(fileId: string): Promise<number>; // 0 if missing
export function appendChunk(path: string, data: Buffer): Promise<void>;
export function readChunk(path: string, offset: number, length: number): Promise<Buffer>;
export function finalizePartial(fileId: string, desiredName: string): Promise<string>; // unique rename, returns final path
export function deletePartial(fileId: string): Promise<void>;
export function listReceivedFiles(): Promise<ReceivedFileInfo[]>;

// services/token.ts
export function generateToken(): string;                       // TOKEN_BYTE_LENGTH random bytes → hex
export function generateFileId(name: string, size: number): string; // fnv1a32(`${name}:${size}`) → 8 hex chars
export function safeEqual(a: string, b: string): boolean;

// services/network.ts
export function getWifiIpAddress(): Promise<string | null>;
export function getDeviceName(): string;

// protocol/framing.ts
export function encodeFrame(type: FrameType, payload: Buffer): Buffer;
export function encodeJsonFrame(type: FrameType, obj: object): Buffer;
export function encodeChunkFrame(meta: ChunkMeta, data: Buffer): Buffer;
export function decodeChunkPayload(payload: Buffer): { meta: ChunkMeta; data: Buffer };
export class FrameParser {
  push(data: Buffer): Frame[]; // incremental; throws FramingError on oversize/corrupt
}

// protocol/messages.ts — for each JSON message: builder returning the typed object is NOT needed;
// provide parse+validate functions that take a Buffer payload and return the typed message or throw ProtocolError:
export function parseHello(p: Buffer): HelloMessage;
export function parseHelloAck(p: Buffer): HelloAckMessage;
export function parseOffer(p: Buffer): OfferMessage;
export function parseOfferAck(p: Buffer): OfferAckMessage;
export function parseChunkAck(p: Buffer): ChunkAckMessage;
export function parseFileDone(p: Buffer): FileDoneMessage;
export function parseFileOk(p: Buffer): FileOkMessage;
export function parseFileFail(p: Buffer): FileFailMessage;
export function parseCancel(p: Buffer): CancelMessage;
```

Notes:
- `react-native-fs` is replaced by the maintained fork **`@dr.pogodin/react-native-fs`** (new-arch support). Only `services/filesystem.ts` may import it.
- File picking: use `@react-native-documents/picker` with `keepLocalCopy` so `PickedFile.uri` is ALWAYS a local `file://` path readable with offsets by react-native-fs (content:// offsets are unreliable). Strip the `file://` prefix before passing paths to react-native-fs.
- Sender flow control: also respect the socket — use `socket.write(data, undefined, cb)` completion callbacks combined with the SEND_WINDOW unacked-chunk cap.

## Cross-cutting rules

- TypeScript strict. No `any` except where a lib forces it (annotate why).
- All sizes/timeouts/ports come from `src/constants.ts`. No magic numbers.
- Every module: single responsibility, no UI imports in transfer/protocol/services layers.
- Error paths: every async boundary try/catches and surfaces to store `error` or transfer `status: 'failed'` — no unhandled rejections.
- Progress throttling: UI progress updates at most every 250ms per transfer (PROGRESS_UPDATE_INTERVAL_MS).
- Speed calc: sliding window of last 3s of byte deltas.

## Native config

- Android `AndroidManifest.xml`: `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CAMERA`.
- iOS `Info.plist`: `NSCameraUsageDescription`, `NSLocalNetworkUsageDescription`, `UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace`.
- `react-native-vision-camera` needs no extra config beyond permissions on modern versions.
