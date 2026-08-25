/**
 * NetworkScanner — discovers ShareQR hosts on the local /24 subnet by
 * sending a lightweight DISCOVER probe to TCP_PORT on each candidate IP.
 * Only devices that are currently hosting (server open) reply.
 */

import { Buffer } from 'buffer';
import TcpSocket from 'react-native-tcp-socket';
import { FrameType, TCP_PORT } from '../constants';
import { encodeJsonFrame, FrameParser } from '../protocol/framing';
import { parseDiscoverAck } from '../protocol/messages';

export interface DiscoveredDevice {
  ip: string;
  name: string;
  port: number;
}

const PROBE_TIMEOUT_MS = 600;
const BATCH_SIZE = 20;

function toBuffer(data: string | Uint8Array): Buffer {
  if (typeof data === 'string') {
    return Buffer.from(data, 'utf8');
  }
  return Buffer.isBuffer(data) ? (data as Buffer) : Buffer.from(data);
}

function probeHost(ip: string): Promise<DiscoveredDevice | null> {
  return new Promise(resolve => {
    let resolved = false;
    const done = (device: DiscoveredDevice | null): void => {
      if (!resolved) {
        resolved = true;
        resolve(device);
      }
    };

    const timer = setTimeout(() => {
      try { socket.destroy(); } catch { /* ignore */ }
      done(null);
    }, PROBE_TIMEOUT_MS);

    const parser = new FrameParser();

    const socket = TcpSocket.createConnection(
      { port: TCP_PORT, host: ip },
      () => {
        try {
          socket.write(encodeJsonFrame(FrameType.DISCOVER, {}));
        } catch {
          clearTimeout(timer);
          try { socket.destroy(); } catch { /* ignore */ }
          done(null);
        }
      },
    );

    socket.on('data', (raw: string | Uint8Array) => {
      try {
        const frames = parser.push(toBuffer(raw));
        for (const frame of frames) {
          if (frame.type === FrameType.DISCOVER_ACK) {
            const ack = parseDiscoverAck(frame.payload);
            clearTimeout(timer);
            try { socket.destroy(); } catch { /* ignore */ }
            done({ ip, name: ack.name, port: ack.port });
            return;
          }
        }
      } catch {
        // Invalid or unrelated frame; ignore
      }
      // Unexpected data — close and give up on this host
      clearTimeout(timer);
      try { socket.destroy(); } catch { /* ignore */ }
      done(null);
    });

    socket.on('timeout', () => {
      try { socket.destroy(); } catch { /* ignore */ }
      done(null);
    });

    socket.on('error', () => {
      clearTimeout(timer);
      done(null);
    });

    socket.on('close', () => {
      clearTimeout(timer);
      done(null);
    });
  });
}

/**
 * Scans the /24 subnet of `selfIp` for ShareQR hosts. Calls `onDeviceFound`
 * for each responding host as soon as its reply arrives (streaming results).
 * The optional `signal` lets the caller abort the scan early.
 */
export async function scanSubnet(
  selfIp: string,
  onDeviceFound: (device: DiscoveredDevice) => void,
  signal?: AbortSignal,
): Promise<void> {
  const parts = selfIp.split('.');
  if (parts.length !== 4) {
    return;
  }
  const subnet = `${parts[0]}.${parts[1]}.${parts[2]}`;

  const candidates: string[] = [];
  for (let i = 1; i <= 254; i++) {
    const candidate = `${subnet}.${i}`;
    if (candidate !== selfIp) {
      candidates.push(candidate);
    }
  }

  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    if (signal?.aborted) {
      break;
    }
    const batch = candidates.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map(ip => probeHost(ip)));
    for (const device of results) {
      if (device !== null && !signal?.aborted) {
        onDeviceFound(device);
      }
    }
  }
}
