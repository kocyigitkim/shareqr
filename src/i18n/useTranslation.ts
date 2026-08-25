import { useAppStore } from '../store/useAppStore';
import { TRANSLATIONS } from './index';

export function useTranslation() {
  const lang = useAppStore((s) => s.lang);
  return TRANSLATIONS[lang];
}
