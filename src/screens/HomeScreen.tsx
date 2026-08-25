import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import {
  BluetoothIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  LaptopIcon,
  LockIcon,
  PhoneIcon,
  QRIcon,
  RefreshIcon,
  ScanIcon,
  SettingsIcon,
  WifiIcon,
} from '../components/Icon';
import { useTheme, DARK_COLORS } from '../components/theme';
import { useTranslation } from '../i18n/useTranslation';
import type { TabScreenProps } from '../navigation';
import {
  scanSubnet,
  type DiscoveredDevice,
} from '../discovery/NetworkScanner';

type ScanState = 'idle' | 'scanning' | 'done';

export function HomeScreen({ navigation }: TabScreenProps<'HomeTab'>) {
  const C = useTheme();
  const t = useTranslation();

  const isDark = C.background === DARK_COLORS.background;

  const [wifiConnected, setWifiConnected] = useState(false);
  const [wifiSsid, setWifiSsid] = useState<string | null>(null);
  const [selfIp, setSelfIp] = useState<string | null>(null);
  const [devices, setDevices] = useState<DiscoveredDevice[]>([]);
  const [scanState, setScanState] = useState<ScanState>('idle');
  const abortRef = useRef<AbortController | null>(null);

  // Subscribe to network info changes
  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => {
      if (state.type === 'wifi' && state.isConnected) {
        setWifiConnected(true);
        setWifiSsid(state.details?.ssid ?? null);
        setSelfIp(state.details?.ipAddress ?? null);
      } else {
        setWifiConnected(false);
        setWifiSsid(null);
        setSelfIp(null);
      }
    });
    // Fetch once on mount
    NetInfo.fetch().then(state => {
      if (state.type === 'wifi' && state.isConnected) {
        setWifiConnected(true);
        setWifiSsid((state.details as any)?.ssid ?? null);
        setSelfIp((state.details as any)?.ipAddress ?? null);
      }
    }).catch(() => {});
    return () => unsub();
  }, []);

  const startScan = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setDevices([]);
    setScanState('scanning');

    const ip = selfIp;
    if (!ip) {
      setScanState('done');
      return;
    }

    scanSubnet(
      ip,
      (device) => {
        setDevices(prev => {
          if (prev.some(d => d.ip === device.ip)) return prev;
          return [...prev, device];
        });
      },
      controller.signal,
    )
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setScanState('done');
        }
      });
  }, [selfIp]);

  // Auto-scan when WiFi IP becomes available
  useEffect(() => {
    if (selfIp) {
      startScan();
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [selfIp]); // eslint-disable-line react-hooks/exhaustive-deps

  const connectionLabel = wifiSsid
    ? `Wi-Fi · ${wifiSsid}`
    : wifiConnected
      ? t.wifiAndBluetooth
      : 'WiFi bağlı değil';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.background }]} edges={['top']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.background}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <Text style={[styles.appName, { color: C.text }]}>{t.appName}</Text>
          <View style={styles.headerRight}>
            <WifiIcon color={wifiConnected ? C.success : C.muted} size={20} />
            <View style={styles.hgap} />
            <BluetoothIcon color={C.muted} size={18} />
            <View style={styles.hgap} />
            <Pressable
              onPress={() => navigation.navigate('Settings')}
              hitSlop={8}
            >
              <SettingsIcon color={C.textSecondary} size={22} />
            </Pressable>
          </View>
        </View>

        {/* ── Status Badge ── */}
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: C.surface,
              borderColor: wifiConnected ? C.successDim : C.border,
              borderWidth: 1,
            },
          ]}
        >
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: wifiConnected ? C.successDim : C.dangerDim },
            ]}
          >
            <CheckCircleIcon
              size={16}
              color={wifiConnected ? C.success : C.muted}
            />
            <Text
              style={[
                styles.statusBadgeText,
                { color: wifiConnected ? C.success : C.muted },
              ]}
            >
              {wifiConnected ? t.ready : 'Bağlı Değil'}
            </Text>
          </View>
          <Text style={[styles.statusSub, { color: C.textSecondary }]}>
            {connectionLabel}
          </Text>
        </View>

        {/* ── Nearby Devices ── */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: C.text }]}>
            {t.nearbyDevices}
          </Text>
          <Pressable hitSlop={8} onPress={startScan} disabled={!wifiConnected || scanState === 'scanning'}>
            {scanState === 'scanning' ? (
              <ActivityIndicator size="small" color={C.accent} />
            ) : (
              <RefreshIcon size={18} color={wifiConnected ? C.accent : C.muted} />
            )}
          </Pressable>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: C.surface, borderColor: C.border },
          ]}
        >
          {devices.length === 0 ? (
            <View style={styles.emptyDevices}>
              {scanState === 'scanning' ? (
                <>
                  <ActivityIndicator size="small" color={C.accent} />
                  <Text style={[styles.emptyText, { color: C.textSecondary }]}>
                    Cihazlar aranıyor…
                  </Text>
                </>
              ) : (
                <Text style={[styles.emptyText, { color: C.muted }]}>
                  {wifiConnected ? t.noDevices : 'WiFi ağına bağlanın'}
                </Text>
              )}
            </View>
          ) : (
            devices.map((dev, i) => {
              const Icon = dev.name.toLowerCase().includes('mac') ||
                dev.name.toLowerCase().includes('laptop')
                ? LaptopIcon
                : PhoneIcon;
              return (
                <View key={dev.ip}>
                  {i > 0 && (
                    <View style={[styles.divider, { backgroundColor: C.border }]} />
                  )}
                  <View style={styles.deviceRow}>
                    <View
                      style={[
                        styles.deviceIcon,
                        { backgroundColor: C.accentDim },
                      ]}
                    >
                      <Icon color={C.accent} size={18} />
                    </View>
                    <View style={styles.deviceInfo}>
                      <Text style={[styles.deviceName, { color: C.text }]}>
                        {dev.name}
                      </Text>
                      <Text
                        style={[styles.deviceMeta, { color: C.textSecondary }]}
                      >
                        {dev.ip} · Port {dev.port}
                      </Text>
                    </View>
                    <View
                      style={[styles.connDot, { backgroundColor: C.success }]}
                    />
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* ── Action Buttons ── */}
        <Pressable
          style={({ pressed }) => [
            styles.actionBtn,
            { backgroundColor: C.accent, opacity: pressed ? 0.85 : 1 },
          ]}
          onPress={() => navigation.navigate('Host')}
        >
          <View
            style={[
              styles.actionIconWrap,
              { backgroundColor: 'rgba(255,255,255,0.2)' },
            ]}
          >
            <QRIcon color={C.white} size={22} />
          </View>
          <Text style={[styles.actionBtnText, { color: C.white }]}>
            {t.connectWithQR}
          </Text>
          <ChevronRightIcon color={C.white} size={20} />
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: C.surface,
              borderWidth: 1,
              borderColor: C.border,
              opacity: pressed ? 0.8 : 1,
              marginTop: 12,
            },
          ]}
          onPress={() => navigation.navigate('Scan')}
        >
          <View
            style={[
              styles.actionIconWrap,
              { backgroundColor: C.accentDim },
            ]}
          >
            <ScanIcon color={C.accent} size={22} />
          </View>
          <Text style={[styles.actionBtnText, { color: C.text }]}>
            {t.scanDevice}
          </Text>
          <ChevronRightIcon color={C.muted} size={20} />
        </Pressable>

        {/* ── Security Card ── */}
        <View
          style={[
            styles.securityCard,
            {
              backgroundColor: C.surfaceElevated,
              borderColor: C.border,
              borderWidth: 1,
            },
          ]}
        >
          <View style={[styles.securityIcon, { backgroundColor: C.accentDim }]}>
            <LockIcon color={C.accent} size={20} />
          </View>
          <View style={styles.securityText}>
            <Text style={[styles.securityTitle, { color: C.text }]}>
              {t.securityTitle}
            </Text>
            <Text style={[styles.securityDesc, { color: C.textSecondary }]}>
              {t.securityDesc}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 20,
  },
  appName: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hgap: { width: 10 },
  statusCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusBadgeText: {
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },
  statusSub: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
    marginLeft: 8,
    textAlign: 'right',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 24,
    overflow: 'hidden',
    minHeight: 64,
  },
  emptyDevices: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 20,
  },
  emptyText: {
    fontSize: 14,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  deviceIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  deviceInfo: { flex: 1 },
  deviceName: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  deviceMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  connDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  actionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  actionBtnText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  securityCard: {
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 24,
  },
  securityIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  securityText: { flex: 1 },
  securityTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  securityDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
});
