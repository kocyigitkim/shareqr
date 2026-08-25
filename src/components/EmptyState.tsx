import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from './theme';

interface EmptyStateProps {
  emoji: string;
  text: string;
}

export function EmptyState({ emoji, text }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.emoji}>{emoji}</Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  emoji: {
    fontSize: 40,
    marginBottom: 12,
  },
  text: {
    color: COLORS.muted,
    fontSize: 15,
    textAlign: 'center',
  },
});
