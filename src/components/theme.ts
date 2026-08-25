import { useColorScheme } from 'react-native';
import { useAppStore } from '../store/useAppStore';

export interface ColorTheme {
  background: string;
  surface: string;
  surfaceElevated: string;
  accent: string;
  accentDim: string;
  success: string;
  successDim: string;
  danger: string;
  dangerDim: string;
  warning: string;
  text: string;
  textSecondary: string;
  muted: string;
  border: string;
  white: string;
  overlay: string;
  tabBar: string;
}

export const DARK_COLORS: ColorTheme = {
  background: '#0B0E17',
  surface: '#161B2E',
  surfaceElevated: '#1E2640',
  accent: '#4F8CFF',
  accentDim: 'rgba(79,140,255,0.15)',
  success: '#22C55E',
  successDim: 'rgba(34,197,94,0.15)',
  danger: '#F87171',
  dangerDim: 'rgba(248,113,113,0.15)',
  warning: '#FBBF24',
  text: '#E2E8F0',
  textSecondary: '#94A3B8',
  muted: '#475569',
  border: 'rgba(255,255,255,0.08)',
  white: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.65)',
  tabBar: '#0F1422',
};

export const LIGHT_COLORS: ColorTheme = {
  background: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceElevated: '#E8EEF6',
  accent: '#3B82F6',
  accentDim: 'rgba(59,130,246,0.12)',
  success: '#16A34A',
  successDim: 'rgba(22,163,74,0.12)',
  danger: '#DC2626',
  dangerDim: 'rgba(220,38,38,0.12)',
  warning: '#D97706',
  text: '#0F172A',
  textSecondary: '#475569',
  muted: '#94A3B8',
  border: 'rgba(0,0,0,0.08)',
  white: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.5)',
  tabBar: '#FFFFFF',
};

export function useTheme(): ColorTheme {
  const themeMode = useAppStore((s) => s.themeMode);
  const systemScheme = useColorScheme();

  if (themeMode === 'system') {
    return systemScheme === 'light' ? LIGHT_COLORS : DARK_COLORS;
  }
  return themeMode === 'light' ? LIGHT_COLORS : DARK_COLORS;
}

/** Backward-compat alias (static dark palette). */
export const COLORS = DARK_COLORS;
