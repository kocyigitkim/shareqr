import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { Button } from '../components/Button';
import {
  ArrowLeftIcon,
  CameraIcon,
  InfoIcon,
  RefreshIcon,
  ShieldIcon,
} from '../components/Icon';
import { useTheme } from '../components/theme';
import { useTranslation } from '../i18n/useTranslation';
import type { RootStackScreenProps } from '../navigation';
import type { QrPayload } from '../protocol/types';
import { SessionManager } from '../session/SessionManager';
import { useSessionStore } from '../store/useSessionStore';
import { QR_VERSION } from '../constants';

const QR_SIZE = 220;
const COUNTDOWN_TICK_MS = 1000;
const MS_PER_SEC = 1000;

/** Seconds remaining until `expiresAt`, floored at 0. */
function secsUntil(expiresAt: number): number {
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / MS_PER_SEC));
}

export function HostScreen({ navigation }: RootStackScreenProps<'Host'>) {
  const C = useTheme();
  const t = useTranslation();
  const mode = useSessionStore((s) => s.mode);
  const hostInfo = useSessionStore((s) => s.hostInfo);
  const [startError, setStartError] = useState<string | null>(null);
  const [secsLeft, setSecsLeft] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startHosting = () => {
    setStartError(null);
    SessionManager.shared.startHosting().catch((err: unknown) => {
      setStartError(err instanceof Error ? err.message : String(err));
    });
  };

  // Rotate the pairing token in place (server stays up) and reset the timer.
  const refreshCode = () => {
    const info = SessionManager.shared.refreshToken();
    if (info != null) {
      setSecsLeft(secsUntil(info.expiresAt));
    } else {
      // Not hosting anymore (e.g. after an error): do a full restart.
      startHosting();
    }
  };

  useEffect(() => {
    startHosting();
    return () => {
      if (useSessionStore.getState().mode === 'hosting') {
        SessionManager.shared.disconnect();
      }
    };
  }, []);

  useEffect(() => {
    if (mode === 'connected') {
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'Session' } }],
      });
    }
  }, [mode, navigation]);

  // Countdown derived from the real token expiry, so the visible timer and the
  // server-side TTL can never disagree.
  useEffect(() => {
    if (hostInfo == null) return;
    setSecsLeft(secsUntil(hostInfo.expiresAt));
    timerRef.current = setInterval(() => {
      const left = secsUntil(hostInfo.expiresAt);
      setSecsLeft(left);
      if (left <= 0 && timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }, COUNTDOWN_TICK_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [hostInfo]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const qrPayload: QrPayload | null =
    hostInfo != null
      ? {
          v: QR_VERSION,
          ip: hostInfo.ip,
          port: hostInfo.port,
          token: hostInfo.token,
          name: hostInfo.name,
        }
      : null;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: C.border }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          style={[styles.backBtn, { backgroundColor: C.surface }]}
        >
          <ArrowLeftIcon color={C.text} size={20} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: C.text }]}>
          {t.qrScreenTitle}
        </Text>
        <Pressable hitSlop={8}>
          <InfoIcon color={C.muted} size={22} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* QR Card */}
        <View style={[styles.qrCard, { backgroundColor: C.surface, borderColor: C.border }]}>
          {startError != null ? (
            <View style={styles.qrPlaceholder}>
              <Text style={[styles.errorText, { color: C.danger }]}>
                {t.startError}: {startError}
              </Text>
            </View>
          ) : qrPayload == null ? (
            <View style={styles.qrPlaceholder}>
              <ActivityIndicator size="large" color={C.accent} />
              <Text style={[styles.loadingText, { color: C.textSecondary }]}>
                {t.starting}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.qrCodeWrap}>
                <View style={styles.qrInner}>
                  <QRCode
                    value={JSON.stringify(qrPayload)}
                    size={QR_SIZE}
                    backgroundColor="#ffffff"
                    color="#000000"
                  />
                </View>
                {secsLeft === 0 && (
                  <View style={[styles.expiredOverlay, { backgroundColor: C.overlay }]}>
                    <Text style={[styles.expiredText, { color: C.white }]}>
                      {t.codeExpired}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.scanInstruction, { color: C.text }]}>
                {t.scanInstruction}
              </Text>
              <Text style={[styles.pairingHint, { color: C.textSecondary }]}>
                {t.pairingHint}
              </Text>
              <View style={[styles.timerRow, { backgroundColor: C.surfaceElevated }]}>
                <Text style={[styles.timerLabel, { color: C.textSecondary }]}>
                  {t.codeTimer}
                </Text>
                <Text
                  style={[
                    styles.timerValue,
                    { color: secsLeft <= 30 ? C.danger : C.success },
                  ]}
                >
                  {formatTime(secsLeft)}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* Divider */}
        <View style={styles.orRow}>
          <View style={[styles.orLine, { backgroundColor: C.border }]} />
          <Text style={[styles.orText, { color: C.muted }]}>{t.orDivider}</Text>
          <View style={[styles.orLine, { backgroundColor: C.border }]} />
        </View>

        {/* Scan option */}
        <Pressable
          style={({ pressed }) => [
            styles.scanCard,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
          onPress={() => {
            navigation.replace('Scan');
          }}
        >
          <View style={[styles.scanIcon, { backgroundColor: C.accentDim }]}>
            <CameraIcon color={C.accent} size={24} />
          </View>
          <View style={styles.scanText}>
            <Text style={[styles.scanTitle, { color: C.text }]}>
              {t.scanCamera}
            </Text>
            <Text style={[styles.scanHint, { color: C.textSecondary }]}>
              {t.scanCameraHint}
            </Text>
          </View>
        </Pressable>

        {/* Refresh button */}
        <View style={styles.refreshWrap}>
          <Button
            title={t.refreshCode}
            variant="ghost"
            fullWidth
            icon={<RefreshIcon color={C.accent} size={18} />}
            onPress={refreshCode}
          />
        </View>

        {/* Footer security note */}
        <View style={styles.securityFooter}>
          <ShieldIcon color={C.success} size={16} />
          <Text style={[styles.securityText, { color: C.textSecondary }]}>
            {t.e2eEncryption}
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
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  scroll: { paddingHorizontal: 20, paddingVertical: 20, paddingBottom: 40 },
  qrCard: {
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
  },
  qrPlaceholder: {
    height: QR_SIZE + 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
  },
  qrCodeWrap: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 18,
  },
  qrInner: {
    padding: 12,
    backgroundColor: '#ffffff',
    borderRadius: 16,
  },
  expiredOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  expiredText: {
    fontSize: 18,
    fontWeight: '700',
  },
  scanInstruction: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  pairingHint: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
    paddingHorizontal: 10,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  timerLabel: {
    fontSize: 13,
  },
  timerValue: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth },
  orText: {
    marginHorizontal: 12,
    fontSize: 13,
    fontWeight: '500',
  },
  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  scanIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  scanText: { flex: 1 },
  scanTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  scanHint: {
    fontSize: 13,
  },
  refreshWrap: {
    marginBottom: 20,
  },
  securityFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  securityText: {
    fontSize: 13,
  },
});
