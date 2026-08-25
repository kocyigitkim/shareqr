import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  errorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
} from '@react-native-documents/picker';
import type { FileToCopy, NonEmptyArray } from '@react-native-documents/picker';
import KeepAwake from '@sayem314/react-native-keep-awake';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { formatBytes, formatSpeed } from '../components/format';
import { useTheme } from '../components/theme';
import {
  ArrowLeftIcon,
  DownloadIcon,
  FileIcon,
  MoreVerticalIcon,
  PauseIcon,
  PlayIcon,
  SendIcon,
  ShieldCheckIcon,
  UploadIcon,
  XIcon,
} from '../components/Icon';
import { useTranslation } from '../i18n/useTranslation';
import type { TabScreenProps } from '../navigation';
import type { PickedFile, TransferState } from '../protocol/types';
import { SessionManager } from '../session/SessionManager';
import { useSessionStore } from '../store/useSessionStore';
import { useHistoryStore } from '../store/useHistoryStore';

const FALLBACK_FILE_NAME = 'dosya';

function NoSession({ onGoHome }: { onGoHome: () => void }) {
  const C = useTheme();
  const t = useTranslation();
  return (
    <View style={[styles.noSessionRoot, { backgroundColor: C.background }]}>
      <View style={[styles.noSessionCard, { backgroundColor: C.surface }]}>
        <SendIcon color={C.muted} size={48} strokeWidth={1.2} />
        <Text style={[styles.noSessionTitle, { color: C.text }]}>
          {t.noActiveTransfer}
        </Text>
        <Text style={[styles.noSessionSub, { color: C.textSecondary }]}>
          {t.connectWithQR}
        </Text>
        <View style={{ height: 20 }} />
        <Button title={t.goHome} variant="ghost" onPress={onGoHome} />
      </View>
    </View>
  );
}

function TransferCard({
  transfer,
  onCancel,
}: {
  transfer: TransferState;
  onCancel: (id: string) => void;
}) {
  const C = useTheme();
  const t = useTranslation();
  const percent =
    transfer.size > 0
      ? Math.min(100, (transfer.bytesTransferred / transfer.size) * 100)
      : transfer.status === 'completed'
        ? 100
        : 0;
  const isActive = transfer.status === 'active';
  const cancellable =
    transfer.status === 'pending' || transfer.status === 'active';

  const statusColors: Record<string, string> = {
    pending: C.warning,
    active: C.accent,
    paused: C.warning,
    completed: C.success,
    failed: C.danger,
    cancelled: C.muted,
  };

  const statusLabels: Record<string, string> = {
    pending: t.statusPending,
    active: t.statusActive,
    paused: t.pauseBtn,
    completed: t.statusCompleted,
    failed: t.statusFailed,
    cancelled: t.statusCancelled,
  };

  return (
    <View style={[styles.transferCard, { backgroundColor: C.surface, borderColor: C.border }]}>
      <View style={styles.transferTop}>
        <View style={[styles.fileIconWrap, { backgroundColor: C.accentDim }]}>
          {transfer.direction === 'send' ? (
            <UploadIcon color={C.accent} size={18} />
          ) : (
            <DownloadIcon color={C.accent} size={18} />
          )}
        </View>
        <View style={styles.transferInfo}>
          <Text style={[styles.fileName, { color: C.text }]} numberOfLines={1} ellipsizeMode="middle">
            {transfer.name}
          </Text>
          <View style={styles.transferMeta}>
            <Text style={[styles.fileSize, { color: C.textSecondary }]}>
              {formatBytes(transfer.size)}
            </Text>
            {isActive && (
              <Text style={[styles.transferSpeed, { color: C.accent }]}>
                {formatSpeed(transfer.bps)}
              </Text>
            )}
          </View>
        </View>
        {cancellable && (
          <Pressable
            onPress={() => onCancel(transfer.fileId)}
            hitSlop={8}
            style={[styles.cancelBtn, { backgroundColor: C.dangerDim }]}
          >
            <XIcon color={C.danger} size={14} />
          </Pressable>
        )}
      </View>

      {/* Progress bar */}
      <View style={[styles.progressTrack, { backgroundColor: C.surfaceElevated }]}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${percent}%`,
              backgroundColor:
                transfer.status === 'failed' ? C.danger : C.accent,
            },
          ]}
        />
      </View>

      <View style={styles.transferBottom}>
        <View style={[styles.statusDot, { backgroundColor: statusColors[transfer.status] ?? C.muted }]} />
        <Text style={[styles.statusText, { color: statusColors[transfer.status] ?? C.muted }]}>
          {statusLabels[transfer.status] ?? transfer.status}
        </Text>
        {isActive && (
          <Text style={[styles.percentText, { color: C.textSecondary }]}>
            {percent.toFixed(0)}%
          </Text>
        )}
      </View>
    </View>
  );
}

export function SessionScreen({ navigation }: TabScreenProps<'Session'>) {
  const C = useTheme();
  const t = useTranslation();
  const mode = useSessionStore((s) => s.mode);
  const peerName = useSessionStore((s) => s.peerName);
  const transfers = useSessionStore((s) => s.transfers);
  const receivedFiles = useSessionStore((s) => s.receivedFiles);
  const leavingRef = useRef(false);
  const addHistory = useHistoryStore((s) => s.add);

  useEffect(() => {
    if (mode !== 'connected' && mode !== 'idle') {
      // connection was lost while session was active
    }
    if (mode === 'idle' && leavingRef.current) {
      // already handled
    }
  }, [mode]);

  useEffect(() => {
    // Record completed/failed transfers to history
    Object.values(transfers).forEach((tr) => {
      if (tr.status === 'completed' || tr.status === 'failed' || tr.status === 'cancelled') {
        addHistory({
          id: tr.fileId,
          name: tr.name,
          size: tr.size,
          direction: tr.direction,
          peerName: peerName ?? 'Unknown',
          completedAt: Date.now(),
          status: tr.status as 'completed' | 'failed' | 'cancelled',
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transfers]);

  const disconnect = useCallback(() => {
    leavingRef.current = true;
    SessionManager.shared.disconnect();
  }, []);

  const cancelTransfer = useCallback((fileId: string) => {
    SessionManager.shared.cancelTransfer(fileId);
  }, []);

  const pickAndSend = useCallback(async () => {
    try {
      const picked = await pick({ allowMultiSelection: true });
      if (picked.length === 0) return;
      const toCopy = picked.map((f) => ({
        uri: f.uri,
        fileName: f.name ?? FALLBACK_FILE_NAME,
      }));
      const copies = await keepLocalCopy({
        files: toCopy as NonEmptyArray<FileToCopy>,
        destination: 'cachesDirectory',
      });
      const files: PickedFile[] = [];
      copies.forEach((copy, index) => {
        const source = picked[index];
        if (copy.status !== 'success' || source == null) return;
        if (source.size == null) return;
        files.push({
          uri: copy.localUri,
          name: source.name ?? FALLBACK_FILE_NAME,
          size: source.size,
          mime: source.type ?? undefined,
        });
      });
      if (files.length > 0) {
        SessionManager.shared.sendFiles(files);
      }
    } catch (err) {
      if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) return;
      useSessionStore.getState().setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const sortedTransfers = useMemo(
    () => Object.values(transfers).sort((a, b) => b.startedAt - a.startedAt),
    [transfers],
  );

  const activeTransfer = useMemo(
    () =>
      sortedTransfers.find(t => t.status === 'active' || t.status === 'paused') ??
      sortedTransfers[0] ??
      null,
    [sortedTransfers],
  );

  const isPaused = activeTransfer?.status === 'paused';
  const isActiveOrPaused =
    activeTransfer?.status === 'active' || activeTransfer?.status === 'paused';

  const pauseActive = useCallback(() => {
    if (activeTransfer?.status === 'active') {
      SessionManager.shared.pauseTransfer(activeTransfer.fileId);
    }
  }, [activeTransfer]);

  const resumeActive = useCallback(() => {
    if (activeTransfer?.status === 'paused') {
      SessionManager.shared.resumeTransfer(activeTransfer.fileId);
    }
  }, [activeTransfer]);

  const cancelActive = useCallback(() => {
    if (activeTransfer != null) {
      SessionManager.shared.cancelTransfer(activeTransfer.fileId);
    }
  }, [activeTransfer]);

  const activePercent =
    activeTransfer && activeTransfer.size > 0
      ? Math.min(100, (activeTransfer.bytesTransferred / activeTransfer.size) * 100)
      : activeTransfer?.status === 'completed'
        ? 100
        : 0;

  const goHome = useCallback(() => {
    navigation.navigate('HomeTab');
  }, [navigation]);

  if (mode !== 'connected') {
    return <NoSession onGoHome={goHome} />;
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.background }]} edges={['top']}>
      <KeepAwake />

      {/* Header */}
      <View style={[styles.sessionHeader, { borderBottomColor: C.border }]}>
        <Pressable
          onPress={disconnect}
          hitSlop={8}
          style={[styles.backBtn, { backgroundColor: C.surface }]}
        >
          <ArrowLeftIcon color={C.text} size={20} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: C.text }]} numberOfLines={1}>
            {peerName ?? '—'}
          </Text>
          <Text style={[styles.headerSub, { color: C.success }]}>● {t.connectedLabel}</Text>
        </View>
        <Pressable hitSlop={8}>
          <MoreVerticalIcon color={C.muted} size={22} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Active Transfer Card */}
        {activeTransfer != null && (activeTransfer.status === 'active' || activeTransfer.status === 'paused') && (
          <View style={[styles.activeCard, { backgroundColor: C.surface, borderColor: C.border }]}>
            <View style={styles.activeCardTop}>
              <View style={[styles.activeFileIcon, { backgroundColor: C.accentDim }]}>
                <FileIcon color={C.accent} size={28} strokeWidth={1.4} />
              </View>
              <View style={styles.activeFileInfo}>
                <Text style={[styles.activeFileName, { color: C.text }]} numberOfLines={2} ellipsizeMode="middle">
                  {activeTransfer.name}
                </Text>
                <Text style={[styles.activeFileSize, { color: C.textSecondary }]}>
                  {formatBytes(activeTransfer.bytesTransferred)} / {formatBytes(activeTransfer.size)}
                </Text>
              </View>
            </View>

            <Text style={[styles.bigPercent, { color: C.accent }]}>
              {activePercent.toFixed(0)}%
            </Text>

            <View style={[styles.bigProgressTrack, { backgroundColor: C.surfaceElevated }]}>
              <View style={[styles.bigProgressFill, { width: `${activePercent}%`, backgroundColor: C.accent }]} />
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={[styles.statLabel, { color: C.textSecondary }]}>{t.speedLabel}</Text>
                <Text style={[styles.statValue, { color: C.text }]}>
                  {formatSpeed(activeTransfer.bps)}
                </Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: C.border }]} />
              <View style={styles.statItem}>
                <Text style={[styles.statLabel, { color: C.textSecondary }]}>{t.transferredLabel}</Text>
                <Text style={[styles.statValue, { color: C.text }]}>
                  {formatBytes(activeTransfer.bytesTransferred)}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Pick & Send Button */}
        <View style={styles.pickWrap}>
          <Button
            title={t.pickAndSend}
            fullWidth
            icon={<UploadIcon color={C.white} size={18} />}
            onPress={() => {
              pickAndSend().catch(() => {});
            }}
          />
        </View>

        {/* Transfer Queue */}
        <View style={styles.queueSection}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: C.text }]}>
              {t.transferQueue} ({sortedTransfers.length})
            </Text>
          </View>

          {sortedTransfers.length === 0 ? (
            <View style={[styles.emptyTransfer, { backgroundColor: C.surface }]}>
              <Text style={[styles.emptyText, { color: C.muted }]}>{t.noTransfers}</Text>
            </View>
          ) : (
            sortedTransfers.map((item) => (
              <TransferCard key={item.fileId} transfer={item} onCancel={cancelTransfer} />
            ))
          )}
        </View>

        {/* Received Files */}
        {receivedFiles.length > 0 && (
          <View style={styles.receivedSection}>
            <Text style={[styles.sectionTitle, { color: C.text }]}>{t.receivedFiles}</Text>
            {receivedFiles.map((file) => (
              <View
                key={`${file.path}-${file.receivedAt}`}
                style={[styles.receivedRow, { backgroundColor: C.surface, borderColor: C.border }]}
              >
                <View style={[styles.receivedIcon, { backgroundColor: C.successDim }]}>
                  <DownloadIcon color={C.success} size={16} />
                </View>
                <View style={styles.receivedInfo}>
                  <Text style={[styles.receivedName, { color: C.text }]} numberOfLines={1} ellipsizeMode="middle">
                    {file.name}
                  </Text>
                  <Text style={[styles.receivedMeta, { color: C.textSecondary }]}>
                    {formatBytes(file.size)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Footer */}
        <View style={[styles.footer, { borderTopColor: C.border }]}>
          <ShieldCheckIcon color={C.success} size={14} />
          <Text style={[styles.footerText, { color: C.textSecondary }]}>
            {t.connectionSafe}
          </Text>
        </View>
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={[styles.actionBar, { backgroundColor: C.surface, borderTopColor: C.border }]}>
        {/* Pause — only when active */}
        <Pressable
          style={[
            styles.actionBarBtn,
            { backgroundColor: C.surfaceElevated, opacity: isActiveOrPaused && !isPaused ? 1 : 0.4 },
          ]}
          disabled={!isActiveOrPaused || isPaused}
          onPress={pauseActive}
        >
          <PauseIcon color={C.text} size={18} />
          <Text style={[styles.actionBarLabel, { color: C.text }]}>{t.pauseBtn}</Text>
        </Pressable>

        {/* Resume — only when paused */}
        <Pressable
          style={[
            styles.actionBarBtn,
            { backgroundColor: isPaused ? C.accent : C.surfaceElevated, opacity: isPaused ? 1 : 0.4 },
          ]}
          disabled={!isPaused}
          onPress={resumeActive}
        >
          <PlayIcon color={isPaused ? C.white : C.muted} size={18} />
          <Text style={[styles.actionBarLabel, { color: isPaused ? C.white : C.muted }]}>
            {t.resumeBtn}
          </Text>
        </Pressable>

        {/* Cancel active transfer (not disconnect) */}
        <Pressable
          style={[
            styles.actionBarBtn,
            { backgroundColor: C.dangerDim, opacity: isActiveOrPaused ? 1 : 0.4 },
          ]}
          disabled={!isActiveOrPaused}
          onPress={() => {
            Alert.alert(
              t.cancelBtn,
              t.cancelConfirm,
              [
                { text: t.keepGoing, style: 'cancel' },
                { text: t.cancelBtn, style: 'destructive', onPress: cancelActive },
              ],
            );
          }}
        >
          <XIcon color={C.danger} size={18} />
          <Text style={[styles.actionBarLabel, { color: C.danger }]}>{t.cancelBtn}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  noSessionRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  noSessionCard: {
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
  },
  noSessionTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 6,
  },
  noSessionSub: {
    fontSize: 14,
    textAlign: 'center',
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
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
  headerCenter: { flex: 1 },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  activeCard: {
    margin: 16,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
  },
  activeCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  activeFileIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  activeFileInfo: { flex: 1 },
  activeFileName: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
    lineHeight: 20,
  },
  activeFileSize: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  bigPercent: {
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -1,
    textAlign: 'center',
    marginBottom: 12,
    fontVariant: ['tabular-nums'],
  },
  bigProgressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 16,
  },
  bigProgressFill: {
    height: '100%',
    borderRadius: 4,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: { flex: 1, alignItems: 'center' },
  statDivider: { width: StyleSheet.hairlineWidth, height: 32 },
  statLabel: { fontSize: 12, marginBottom: 2 },
  statValue: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pickWrap: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
  },
  queueSection: {
    paddingHorizontal: 16,
    paddingBottom: 16,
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
  transferCard: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  transferTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  fileIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  transferInfo: { flex: 1 },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  transferMeta: { flexDirection: 'row', gap: 8 },
  fileSize: { fontSize: 12 },
  transferSpeed: { fontSize: 12, fontWeight: '600' },
  cancelBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: { height: '100%', borderRadius: 2 },
  transferBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, fontWeight: '600', flex: 1 },
  percentText: { fontSize: 12, fontVariant: ['tabular-nums'] },
  receivedSection: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  receivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  receivedIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  receivedInfo: { flex: 1 },
  receivedName: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  receivedMeta: { fontSize: 12 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
    marginBottom: 8,
  },
  footerText: { fontSize: 12, textAlign: 'center', flex: 1 },
  actionBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  actionBarBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
  },
  actionBarLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  emptyTransfer: {
    borderRadius: 14,
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
});
