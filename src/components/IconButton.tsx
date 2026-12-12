import Ionicons from '@expo/vector-icons/Ionicons';
import React, { type ComponentProps } from 'react';
import { Pressable } from 'react-native';
import { radii, sizes, usePalette } from '@/theme/tokens';

export type IconButtonVariant = 'neutral' | 'positive' | 'danger' | 'ghost';

export function IconButton({
  label,
  icon,
  onPress,
  disabled = false,
  busy,
  expanded,
  variant = 'neutral',
  testID,
}: Readonly<{
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  expanded?: boolean;
  variant?: IconButtonVariant;
  testID?: string;
}>) {
  const p = usePalette();
  const tones: Record<IconButtonVariant, { background: string; foreground: string }> = {
    neutral: { background: p['surface-300'], foreground: p.ink },
    positive: { background: p['brand-soft'], foreground: p['brand-ink'] },
    danger: { background: p['surface-300'], foreground: p.danger },
    ghost: { background: 'transparent', foreground: p.ink },
  };
  const { background, foreground } = tones[variant];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled, busy, expanded }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: sizes['tap-min'],
        height: sizes['tap-min'],
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radii['radius-pill'],
        backgroundColor: background,
        opacity: pressed || disabled ? 0.55 : 1,
        flexShrink: 0,
      })}
    >
      <Ionicons name={icon} size={22} color={foreground} />
    </Pressable>
  );
}
