import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light' | 'system';
export type LangCode = 'tr' | 'en';

const THEME_KEY = '@shareqr/theme';
const LANG_KEY = '@shareqr/lang';
const ONBOARDING_KEY = '@shareqr/hasSeenOnboarding';

interface AppState {
  themeMode: ThemeMode;
  lang: LangCode;
  /** True once first-launch onboarding has been completed or skipped. */
  hasSeenOnboarding: boolean;
  /** False until persisted prefs have been read from disk (gates first render). */
  hydrated: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setLang: (lang: LangCode) => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
}

export const useAppStore = create<AppState>()((set) => ({
  themeMode: 'dark',
  lang: 'tr',
  hasSeenOnboarding: false,
  hydrated: false,
  setThemeMode: (themeMode) => {
    set({ themeMode });
    AsyncStorage.setItem(THEME_KEY, themeMode).catch(() => {});
  },
  setLang: (lang) => {
    set({ lang });
    AsyncStorage.setItem(LANG_KEY, lang).catch(() => {});
  },
  completeOnboarding: () => {
    set({ hasSeenOnboarding: true });
    AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch(() => {});
  },
  resetOnboarding: () => {
    set({ hasSeenOnboarding: false });
    AsyncStorage.removeItem(ONBOARDING_KEY).catch(() => {});
  },
}));

// Hydrate persisted prefs once at module load. `hydrated` flips true even on
// error so the UI never hangs on the splash gate.
Promise.all([
  AsyncStorage.getItem(THEME_KEY),
  AsyncStorage.getItem(LANG_KEY),
  AsyncStorage.getItem(ONBOARDING_KEY),
])
  .then(([theme, lang, seen]) => {
    const updates: Partial<AppState> = { hydrated: true };
    if (theme === 'dark' || theme === 'light' || theme === 'system') {
      updates.themeMode = theme;
    }
    if (lang === 'tr' || lang === 'en') {
      updates.lang = lang;
    }
    if (seen === 'true') {
      updates.hasSeenOnboarding = true;
    }
    useAppStore.setState(updates);
  })
  .catch(() => {
    useAppStore.setState({ hydrated: true });
  });
