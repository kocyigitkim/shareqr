import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../components/theme';
import { useTranslation } from '../i18n/useTranslation';
import { formatBytes } from '../components/format';
import {
  CalendarIcon,
  DownloadIcon,
  ShieldCheckIcon,
  UploadIcon,
} from '../components/Icon';
import { useHistoryStore } from '../store/useHistoryStore';

function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) {
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return 'Az önce';
    if (mins < 60) return `${mins} dk önce`;
    return `Bugün ${new Date(timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return new Date(timestamp).toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
  });
}

export function HistoryScreen() {
  const C = useTheme();
  const t = useTranslation();
  const items = useHistoryStore((s) => s.items);
  const [autoSync, setAutoSync] = useState(true);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: C.border }]}>
        <Text style={[styles.headerTitle, { color: C.text }]}>{t.historyTitle}</Text>
        <CalendarIcon color={C.textSecondary} size={22} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Auto Sync Card */}
        <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border }]}>
          <View style={styles.syncRow}>
            <View style={styles.syncLeft}>
              <Text style={[styles.syncTitle, { color: C.text }]}>
                {t.autoSync}
                {autoSync ? (
                  <Text style={[styles.syncBadge, { color: C.success }]}>{' '}{t.autoSyncOn}</Text>
                ) : null}
              </Text>
              <Text style={[styles.syncDesc, { color: C.textSecondary }]}>
                {t.autoSyncDesc}
              </Text>
            </View>
            <Switch
              value={autoSync}
              onValueChange={setAutoSync}
              trackColor={{ false: C.muted, true: C.success }}
              thumbColor={C.white}
            />
          </View>
        </View>

        {/* Recent Transfers */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: C.text }]}>{t.recentTransfers}</Text>
          <Pressable hitSlop={8}>
            <Text style={[styles.seeAll, { color: C.accent }]}>{t.seeAll}</Text>
          </Pressable>
        </View>

        {items.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: C.surface, borderColor: C.border }]}>
            <Text style={[styles.emptyText, { color: C.muted }]}>{t.noHistory}</Text>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            {items.slice(0, 5).map((item, i) => (
              <View key={item.id}>
                {i > 0 && <View style={[styles.divider, { backgroundColor: C.border }]} />}
                <View style={styles.historyRow}>
                  <View
                    style={[
                      styles.fileIcon,
                      {
                        backgroundColor:
                          item.status === 'completed' ? C.successDim : C.dangerDim,
                      },
                    ]}
                  >
                    {item.direction === 'send' ? (
                      <UploadIcon
                        color={item.status === 'completed' ? C.success : C.danger}
                        size={16}
                      />
                    ) : (
                      <DownloadIcon
                        color={item.status === 'completed' ? C.success : C.danger}
                        size={16}
                      />
                    )}
                  </View>
                  <View style={styles.historyInfo}>
                    <Text
                      style={[styles.historyName, { color: C.text }]}
                      numberOfLines={1}
                      ellipsizeMode="middle"
                    >
                      {item.name}
                    </Text>
                    <Text style={[styles.historyMeta, { color: C.textSecondary }]}>
                      {formatBytes(item.size)} • {item.peerName}
                    </Text>
                  </View>
                  <View style={styles.historyRight}>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            item.status === 'completed' ? C.successDim : C.dangerDim,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          {
                            color:
                              item.status === 'completed' ? C.success : C.danger,
                          },
                        ]}
                      >
                        {item.status === 'completed' ? t.successLabel : item.status}
                      </Text>
                    </View>
                    <Text style={[styles.historyTime, { color: C.muted }]}>
                      {formatRelativeTime(item.completedAt)}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Checksum verified card */}
        <View
          style={[
            styles.checksumCard,
            { backgroundColor: C.successDim, borderColor: C.success },
          ]}
        >
          <View style={[styles.checksumIcon, { backgroundColor: C.success }]}>
            <ShieldCheckIcon color={C.white} size={20} />
          </View>
          <View style={styles.checksumText}>
            <Text style={[styles.checksumTitle, { color: C.success }]}>
              {t.checksumVerified}
            </Text>
            <Text style={[styles.checksumDesc, { color: C.success }]}>{t.checksumDesc}</Text>
          </View>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 22, fontWeight: '800' },
  scroll: { paddingHorizontal: 16, paddingBottom: 40, paddingTop: 16 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    justifyContent: 'space-between',
  },
  syncLeft: { flex: 1, marginRight: 12 },
  syncTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  syncBadge: { fontSize: 14, fontWeight: '600' },
  syncDesc: { fontSize: 13, lineHeight: 18 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  seeAll: { fontSize: 14, fontWeight: '600' },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 32,
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyText: { fontSize: 14 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  fileIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  historyInfo: { flex: 1 },
  historyName: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  historyMeta: { fontSize: 12 },
  historyRight: { alignItems: 'flex-end', marginLeft: 8 },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  historyTime: { fontSize: 11 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14 },
  checksumCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginTop: 8,
  },
  checksumIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  checksumText: { flex: 1 },
  checksumTitle: { fontSize: 15, fontWeight: '700', marginBottom: 3 },
  checksumDesc: { fontSize: 12, lineHeight: 16, opacity: 0.85 },
});
