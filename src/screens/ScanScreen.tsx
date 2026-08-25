import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Camera,
  isScannedCode,
  useCameraDevice,
  useCameraPermission,
  useObjectOutput,
} from 'react-native-vision-camera';
import type { ScannedObject, ScannedObjectType } from 'react-native-vision-camera';
import { Button } from '../components/Button';
import { ArrowLeftIcon, ShieldIcon } from '../components/Icon';
import { useTheme } from '../components/theme';
import { useTranslation } from '../i18n/useTranslation';
import { QR_VERSION } from '../constants';
import type { RootStackScreenProps } from '../navigation';
import type { QrPayload } from '../protocol/types';
import { SessionManager } from '../session/SessionManager';
import { useSessionStore } from '../store/useSessionStore';

const RESCAN_DELAY_MS = 2000;
const QR_OBJECT_TYPES: ScannedObjectType[] = ['qr'];

function parseQrPayload(raw: string): QrPayload | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const c = parsed as Record<string, unknown>;
    if (
      c.v === QR_VERSION &&
      typeof c.ip === 'string' &&
      c.ip.length > 0 &&
      typeof c.port === 'number' &&
      Number.isInteger(c.port) &&
      typeof c.token === 'string' &&
      c.token.length > 0 &&
      typeof c.name === 'string'
    ) {
      return { v: c.v, ip: c.ip, port: c.port, token: c.token, name: c.name };
    }
    return null;
  } catch {
    return null;
  }
}

interface ScannerViewProps {
  onObjectsScanned: (objects: ScannedObject[]) => void;
}

function ScannerView({ onObjectsScanned }: ScannerViewProps) {
  const C = useTheme();
  const t = useTranslation();
  const device = useCameraDevice('back');
  const objectOutput = useObjectOutput({ types: QR_OBJECT_TYPES, onObjectsScanned });

  if (device == null) {
    return (
      <View style={[styles.center, { backgroundColor: C.background }]}>
        <Text style={[styles.info, { color: C.text }]}>{t.cameraNotFound}</Text>
      </View>
    );
  }
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive
      outputs={[objectOutput]}
    />
  );
}

export function ScanScreen({ navigation }: RootStackScreenProps<'Scan'>) {
  const C = useTheme();
  const t = useTranslation();
  const { hasPermission, requestPermission } = useCameraPermission();
  const mode = useSessionStore((s) => s.mode);
  const [connecting, setConnecting] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const scannedRef = useRef(false);
  const rearmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!hasPermission) {
      requestPermission().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode === 'connected') {
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'Session' } }],
      });
    }
  }, [mode, navigation]);

  useEffect(() => {
    return () => {
      if (rearmTimerRef.current != null) clearTimeout(rearmTimerRef.current);
    };
  }, []);

  const rearm = useCallback((message: string) => {
    setConnecting(false);
    setScanError(message);
    if (rearmTimerRef.current != null) clearTimeout(rearmTimerRef.current);
    rearmTimerRef.current = setTimeout(() => {
      setScanError(null);
      scannedRef.current = false;
    }, RESCAN_DELAY_MS);
  }, []);

  const handleObjectsScanned = useCallback(
    (objects: ScannedObject[]) => {
      if (scannedRef.current) return;
      const code = objects.find(isScannedCode);
      const value = code?.value;
      if (value == null || value.length === 0) return;
      scannedRef.current = true;
      const payload = parseQrPayload(value);
      if (payload == null) {
        rearm(t.invalidQr);
        return;
      }
      setScanError(null);
      setConnecting(true);
      SessionManager.shared.connectToHost(payload).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        rearm(`${t.connectFailed}: ${message}`);
      });
    },
    [rearm, t],
  );

  const retryPermission = useCallback(() => {
    requestPermission().catch(() => {});
  }, [requestPermission]);

  if (!hasPermission) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: C.background }]}>
        <View style={[styles.permCard, { backgroundColor: C.surface }]}>
          <Text style={[styles.info, { color: C.text }]}>
            {t.cameraPermRequired}
          </Text>
          <View style={{ height: 20 }} />
          <Button title={t.allowPermission} onPress={retryPermission} />
        </View>
        <Pressable
          style={[styles.backFloat, { backgroundColor: C.surface }]}
          onPress={() => navigation.goBack()}
        >
          <ArrowLeftIcon color={C.text} size={22} />
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <ScannerView onObjectsScanned={handleObjectsScanned} />

      {/* Scan frame overlay */}
      <View style={styles.frameOverlay} pointerEvents="none">
        <View style={[styles.frameCorner, styles.frameCornerTL, { borderColor: C.accent }]} />
        <View style={[styles.frameCorner, styles.frameCornerTR, { borderColor: C.accent }]} />
        <View style={[styles.frameCorner, styles.frameCornerBL, { borderColor: C.accent }]} />
        <View style={[styles.frameCorner, styles.frameCornerBR, { borderColor: C.accent }]} />
      </View>

      {/* Back button */}
      <SafeAreaView style={styles.headerFloat} pointerEvents="box-none">
        <Pressable
          style={[styles.backFloat, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
          onPress={() => navigation.goBack()}
        >
          <ArrowLeftIcon color="#fff" size={22} />
        </Pressable>
      </SafeAreaView>

      {/* Bottom info overlay */}
      <View style={styles.bottomOverlay} pointerEvents="none">
        <View style={[styles.hintBox, { backgroundColor: 'rgba(0,0,0,0.65)' }]}>
          <Text style={styles.hintText}>{t.scanHint}</Text>
        </View>
        {scanError != null && (
          <View style={[styles.hintBox, { backgroundColor: 'rgba(248,113,113,0.85)', marginTop: 8 }]}>
            <Text style={[styles.hintText, { color: '#fff' }]}>{scanError}</Text>
          </View>
        )}
        <View style={[styles.securityRow, { marginTop: 12 }]}>
          <ShieldIcon color="#22C55E" size={14} />
          <Text style={styles.securityNote}>
            Eşleştirme uçtan uca şifrelenir.
          </Text>
        </View>
      </View>

      {/* Connecting overlay */}
      {connecting && (
        <View style={[styles.connectingOverlay, { backgroundColor: C.overlay }]}>
          <ActivityIndicator size="large" color={C.accent} />
          <Text style={[styles.connectingText, { color: C.white }]}>
            {t.connecting}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  permCard: {
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  info: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
  headerFloat: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  backFloat: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameCorner: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderWidth: 3,
  },
  frameCornerTL: { top: '30%', left: '15%', borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 4 },
  frameCornerTR: { top: '30%', right: '15%', borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 4 },
  frameCornerBL: { bottom: '30%', left: '15%', borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 4 },
  frameCornerBR: { bottom: '30%', right: '15%', borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 4 },
  bottomOverlay: {
    position: 'absolute',
    bottom: 60,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  hintBox: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  hintText: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
    fontWeight: '500',
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  securityNote: {
    color: '#fff',
    fontSize: 12,
    opacity: 0.8,
  },
  connectingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectingText: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },
});
