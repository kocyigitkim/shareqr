import { Fragment, type FC, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../components/theme';
import { useTranslation } from '../i18n/useTranslation';
import { useAppStore } from '../store/useAppStore';
import type { ThemeMode, LangCode } from '../store/useAppStore';
import {
  CheckIcon,
  ChevronRightIcon,
  InfoIcon,
  MoonIcon,
  MonitorIcon,
  SettingsIcon,
  ShieldIcon,
  SunIcon,
  WifiIcon,
} from '../components/Icon';

function OptionRow({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const C = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [
        styles.optionRow,
        selected && { backgroundColor: C.accentDim },
        pressed && { opacity: 0.7 },
      ]}
      onPress={onPress}
    >
      <Text style={[styles.optionLabel, { color: selected ? C.accent : C.text }]}>
        {label}
      </Text>
      {selected && <CheckIcon color={C.accent} size={18} />}
    </Pressable>
  );
}

function SectionCard({ children }: { children: ReactNode }) {
  const C = useTheme();
  return (
    <View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.border }]}>
      {children}
    </View>
  );
}

function Divider() {
  const C = useTheme();
  return <View style={[styles.divider, { backgroundColor: C.border }]} />;
}

export function SettingsScreen() {
  const C = useTheme();
  const t = useTranslation();
  const themeMode = useAppStore((s) => s.themeMode);
  const lang = useAppStore((s) => s.lang);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const setLang = useAppStore((s) => s.setLang);
  const resetOnboarding = useAppStore((s) => s.resetOnboarding);

  const themeOptions: { label: string; value: ThemeMode; Icon: FC<any> }[] = [
    { label: t.darkModeLabel, value: 'dark', Icon: MoonIcon },
    { label: t.lightModeLabel, value: 'light', Icon: SunIcon },
    { label: t.systemModeLabel, value: 'system', Icon: MonitorIcon },
  ];

  const langOptions: { label: string; value: LangCode }[] = [
    { label: 'Türkçe', value: 'tr' },
    { label: 'English', value: 'en' },
  ];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: C.border }]}>
        <SettingsIcon color={C.accent} size={22} />
        <Text style={[styles.headerTitle, { color: C.text }]}>{t.settingsTitle}</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Language */}
        <Text style={[styles.groupTitle, { color: C.textSecondary }]}>{t.languageLabel}</Text>
        <SectionCard>
          {langOptions.map((opt, i) => (
            <Fragment key={opt.value}>
              {i > 0 && <Divider />}
              <OptionRow
                label={opt.label}
                selected={lang === opt.value}
                onPress={() => setLang(opt.value)}
              />
            </Fragment>
          ))}
        </SectionCard>

        {/* Theme */}
        <Text style={[styles.groupTitle, { color: C.textSecondary }]}>{t.themeLabel}</Text>
        <SectionCard>
          {themeOptions.map((opt, i) => (
            <Fragment key={opt.value}>
              {i > 0 && <Divider />}
              <Pressable
                style={({ pressed }) => [
                  styles.themeRow,
                  themeMode === opt.value && { backgroundColor: C.accentDim },
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => setThemeMode(opt.value)}
              >
                <View style={[styles.themeIcon, { backgroundColor: C.surfaceElevated }]}>
                  <opt.Icon
                    color={themeMode === opt.value ? C.accent : C.textSecondary}
                    size={18}
                  />
                </View>
                <Text
                  style={[
                    styles.themeLabel,
                    { color: themeMode === opt.value ? C.accent : C.text },
                  ]}
                >
                  {opt.label}
                </Text>
                {themeMode === opt.value && (
                  <CheckIcon color={C.accent} size={18} />
                )}
              </Pressable>
            </Fragment>
          ))}
        </SectionCard>

        {/* Connection */}
        <Text style={[styles.groupTitle, { color: C.textSecondary }]}>
          {t.connectionPriority}
        </Text>
        <SectionCard>
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <View style={[styles.settingIcon, { backgroundColor: C.accentDim }]}>
                <WifiIcon color={C.accent} size={16} />
              </View>
              <Text style={[styles.settingLabel, { color: C.text }]}>
                {t.connectionPriorityWifi}
              </Text>
            </View>
            <CheckIcon color={C.accent} size={18} />
          </View>
        </SectionCard>

        {/* Security */}
        <Text style={[styles.groupTitle, { color: C.textSecondary }]}>
          {t.verificationLabel}
        </Text>
        <SectionCard>
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <View style={[styles.settingIcon, { backgroundColor: C.successDim }]}>
                <ShieldIcon color={C.success} size={16} />
              </View>
              <Text style={[styles.settingLabel, { color: C.text }]}>
                {t.verificationSha}
              </Text>
            </View>
            <CheckIcon color={C.success} size={18} />
          </View>
        </SectionCard>

        {/* Help */}
        <SectionCard>
          <Pressable
            style={({ pressed }) => [
              styles.settingRow,
              pressed && { opacity: 0.7 },
            ]}
            onPress={resetOnboarding}
          >
            <View style={styles.settingLeft}>
              <View style={[styles.settingIcon, { backgroundColor: C.accentDim }]}>
                <InfoIcon color={C.accent} size={16} />
              </View>
              <Text style={[styles.settingLabel, { color: C.text }]}>
                {t.showIntro}
              </Text>
            </View>
            <ChevronRightIcon color={C.muted} size={18} />
          </Pressable>
        </SectionCard>

        {/* App info */}
        <View style={styles.appInfo}>
          <Text style={[styles.appVersion, { color: C.muted }]}>ShareQR v1.0.0</Text>
          <Text style={[styles.appMeta, { color: C.muted }]}>
            Güvenli dosya aktarımı
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  headerTitle: { fontSize: 22, fontWeight: '800' },
  scroll: { paddingHorizontal: 16, paddingBottom: 60, paddingTop: 20 },
  groupTitle: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 24,
  },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  optionLabel: { fontSize: 16, fontWeight: '500' },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  themeIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  themeLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingLabel: { fontSize: 15, fontWeight: '500' },
  appInfo: { alignItems: 'center', paddingTop: 8 },
  appVersion: { fontSize: 14, fontWeight: '600', marginBottom: 4 },
  appMeta: { fontSize: 12 },
});
