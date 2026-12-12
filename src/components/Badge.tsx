import Ionicons from '@expo/vector-icons/Ionicons';
import React, { type ComponentProps } from 'react';
import { Text, View } from 'react-native';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';

export type BadgeTone = 'brand' | 'neutral' | 'warning' | 'danger' | 'success';

export function Badge({
  label,
  icon,
  tone = 'neutral',
}: Readonly<{
  label: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  tone?: BadgeTone;
}>) {
  const p = usePalette();
  const stylesByTone: Record<
    BadgeTone,
    { backgroundColor: string; borderColor: string; color: string }
  > = {
    brand: {
      backgroundColor: p['brand-soft'],
      borderColor: p.brand,
      color: p['brand-ink'],
    },
    neutral: {
      backgroundColor: p['surface-300'],
      borderColor: p.line,
      color: p['ink-muted'],
    },
    warning: {
      backgroundColor: p['surface-200'],
      borderColor: p.warning,
      color: p.warning,
    },
    danger: {
      backgroundColor: p['surface-200'],
      borderColor: p.danger,
      color: p.danger,
    },
    success: {
      backgroundColor: p['surface-200'],
      borderColor: p.success,
      color: p.success,
    },
  };
  const { backgroundColor, borderColor, color } = stylesByTone[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing['space-1'],
        paddingHorizontal: spacing['space-2'],
        paddingVertical: 2,
        borderRadius: radii['radius-pill'],
        borderWidth: 1,
        backgroundColor,
        borderColor,
      }}
    >
      {icon ? <Ionicons name={icon} size={12} color={color} /> : null}
      <Text style={[textStyles.caption, { color }]}>{label}</Text>
    </View>
  );
}
