import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './theme';

export type ButtonVariant = 'primary' | 'ghost' | 'danger' | 'surface';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  small?: boolean;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  icon,
  small = false,
}: ButtonProps) {
  const C = useTheme();

  const bgColor = {
    primary: C.accent,
    ghost: 'transparent',
    danger: C.danger,
    surface: C.surface,
  }[variant];

  const textColor = {
    primary: C.white,
    ghost: C.accent,
    danger: C.white,
    surface: C.text,
  }[variant];

  const borderStyle =
    variant === 'ghost'
      ? { borderWidth: 1, borderColor: C.accent }
      : {};

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        small && styles.small,
        { backgroundColor: bgColor },
        borderStyle,
        fullWidth && styles.fullWidth,
        (pressed && !disabled) && styles.pressed,
        (disabled || loading) && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <View style={styles.inner}>
          {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
          <Text style={[styles.label, { color: textColor }, small && styles.labelSmall]}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 20,
  },
  small: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  pressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.4,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    marginRight: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  labelSmall: {
    fontSize: 14,
  },
});
