import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export interface HistoryItem {
  id: string;
  name: string;
  size: number;
  direction: 'send' | 'receive';
  peerName: string;
  completedAt: number;
  status: 'completed' | 'failed' | 'cancelled';
}

interface HistoryState {
  items: HistoryItem[];
  add: (item: HistoryItem) => void;
  clear: () => void;
}

const STORAGE_KEY = '@shareqr/history';

export const useHistoryStore = create<HistoryState>()((set) => ({
  items: [],
  add: (item) => {
    set((s) => {
      const updated = [item, ...s.items].slice(0, 100);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
      return { items: updated };
    });
  },
  clear: () => {
    set({ items: [] });
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  },
}));

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (raw) {
      const items = JSON.parse(raw) as HistoryItem[];
      useHistoryStore.setState({ items });
    }
  })
  .catch(() => {});
