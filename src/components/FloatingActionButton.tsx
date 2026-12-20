import Ionicons from '@expo/vector-icons/Ionicons';
import React, { type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radii, shadows, sizes, spacing, usePalette } from '@/theme/tokens';

export function FloatingActionButton({
  icon = 'add',
  accessibilityLabel,
  onPress,
  disabled = false,
  testID,
}: Readonly<{
  icon?: ComponentProps<typeof Ionicons>['name'];
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}>) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.anchor,
        { bottom: Math.max(spacing['space-4'], insets.bottom + spacing['space-3']) },
      ]}
    >
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: p.brand,
            boxShadow: shadows()['shadow-pop'],
            opacity: disabled || pressed ? 0.72 : 1,
          },
        ]}
      >
        <Ionicons name={icon} size={26} color={p['on-brand']} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    right: spacing['space-4'],
    zIndex: 20,
  },
  button: {
    width: sizes['control-height'],
    height: sizes['control-height'],
    borderRadius: radii['radius-md'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
