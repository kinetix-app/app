import Ionicons from '@expo/vector-icons/Ionicons';
import React, { type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

export type AppActionVariant = 'primary' | 'positive' | 'neutral' | 'danger';

export function AppAction({
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  variant = 'neutral',
  icon,
  compact = false,
  fill = false,
  testID,
}: Readonly<{
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: AppActionVariant;
  compact?: boolean;
  fill?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
  testID?: string;
}>) {
  const p = usePalette();
  const colors = {
    primary: { color: p['on-brand'], backgroundColor: p.brand },
    positive: { color: p['brand-ink'], backgroundColor: p['brand-soft'] },
    neutral: { color: p.ink, backgroundColor: p['surface-300'] },
    danger: { color: p.danger, backgroundColor: p['surface-300'] },
  };
  const { color, backgroundColor } = colors[variant];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => {
        const pressedOpacity = pressed ? 0.75 : 1;
        return [
          styles.action,
          compact && { minHeight: sizes['tap-min'], paddingVertical: spacing['space-2'] },
          fill && { flex: 1 },
          {
            backgroundColor,
            borderColor:
              variant === 'neutral' || variant === 'danger' ? p['line-strong'] : 'transparent',
            opacity: disabled ? 0.5 : pressedOpacity,
          },
        ];
      }}
    >
      {icon ? <Ionicons name={icon} size={20} color={color} /> : null}
      <Text style={[textStyles.label, { color, flexShrink: 1, textAlign: 'center' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    minHeight: sizes['control-height'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-3'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-2'],
  },
});
