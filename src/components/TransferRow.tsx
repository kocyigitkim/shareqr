import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TransferState, TransferStatus } from '../protocol/types';
import { formatBytes, formatSpeed } from './format';
import { useTheme } from './theme';
import { DownloadIcon, UploadIcon, XIcon } from './Icon';

interface TransferRowProps {
  transfer: TransferState;
  onCancel: (fileId: string) => void;
  statusLabels: Record<TransferStatus, string>;
}

export function TransferRow({ transfer, onCancel, statusLabels }: TransferRowProps) {
  const C = useTheme();
  const percent =
    transfer.size > 0
      ? Math.min(100, (transfer.bytesTransferred / transfer.size) * 100)
      : transfer.status === 'completed'
        ? 100
        : 0;
  const isActive = transfer.status === 'active';
  const cancellable = transfer.status === 'pending' || isActive;

  const statusColor =
    transfer.status === 'failed'
      ? C.danger
      : transfer.status === 'completed'
        ? C.success
        : transfer.status === 'active'
          ? C.accent
          : C.muted;

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: C.surface, borderColor: C.border },
      ]}
    >
      <View style={[styles.dirIcon, { backgroundColor: C.accentDim }]}>
        {transfer.direction === 'send' ? (
          <UploadIcon color={C.accent} size={16} />
        ) : (
          <DownloadIcon color={C.accent} size={16} />
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.line}>
          <Text style={[styles.name, { color: C.text }]} numberOfLines={1} ellipsizeMode="middle">
            {transfer.name}
          </Text>
          <Text style={[styles.size, { color: C.textSecondary }]}>
            {formatBytes(transfer.size)}
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: C.surfaceElevated }]}>
          <View
            style={[
              styles.fill,
              {
                width: `${percent}%`,
                backgroundColor:
                  transfer.status === 'failed' ? C.danger : C.accent,
              },
            ]}
          />
        </View>
        <View style={styles.line}>
          <Text style={[styles.status, { color: statusColor }]}>
            {statusLabels[transfer.status]}
          </Text>
          {isActive ? (
            <Text style={[styles.meta, { color: C.textSecondary }]}>
              {percent.toFixed(0)}% · {formatSpeed(transfer.bps)}
            </Text>
          ) : transfer.status === 'failed' && transfer.error != null ? (
            <Text style={[styles.error, { color: C.danger }]} numberOfLines={1}>
              {transfer.error}
            </Text>
          ) : null}
        </View>
      </View>
      {cancellable ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={() => onCancel(transfer.fileId)}
          style={[styles.cancel, { backgroundColor: C.dangerDim }]}
        >
          <XIcon color={C.danger} size={14} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  dirIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  body: { flex: 1 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: { fontSize: 14, fontWeight: '600', flex: 1, marginRight: 8 },
  size: { fontSize: 12 },
  track: {
    height: 4,
    borderRadius: 2,
    marginVertical: 7,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 2 },
  status: { fontSize: 12, fontWeight: '600' },
  meta: { fontSize: 12 },
  error: { fontSize: 11, flex: 1, marginLeft: 8, textAlign: 'right' },
  cancel: {
    marginLeft: 8,
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
