import { create } from 'zustand';
import type {
  HostInfo,
  ReceivedFileInfo,
  TransferState,
} from '../protocol/types';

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
  resetSession(): void;
}

export const useSessionStore = create<SessionStoreState>()((set) => ({
  mode: 'idle',
  hostInfo: null,
  peerName: null,
  transfers: {},
  receivedFiles: [],
  lastError: null,

  setMode: (mode) => set({ mode }),

  setHostInfo: (info) => set({ hostInfo: info }),

  setPeerName: (name) => set({ peerName: name }),

  upsertTransfer: (t) =>
    set((state) => ({ transfers: { ...state.transfers, [t.fileId]: t } })),

  updateTransfer: (fileId, patch) =>
    set((state) => {
      const existing = state.transfers[fileId];
      if (!existing) {
        return state;
      }
      return {
        transfers: { ...state.transfers, [fileId]: { ...existing, ...patch } },
      };
    }),

  addReceivedFile: (f) =>
    set((state) => ({ receivedFiles: [f, ...state.receivedFiles] })),

  setError: (msg) => set({ lastError: msg }),

  resetSession: () =>
    set({
      mode: 'idle',
      hostInfo: null,
      peerName: null,
      transfers: {},
      lastError: null,
    }),
}));
