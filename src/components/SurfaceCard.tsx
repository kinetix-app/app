import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radii, spacing, usePalette } from '@/theme/tokens';

export function SurfaceCard({
  children,
  style,
}: Readonly<React.PropsWithChildren<{ style?: StyleProp<ViewStyle> }>>) {
  const p = usePalette();
  return (
    <View style={[styles.card, { backgroundColor: p['surface-200'] }, style]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing['space-4'],
    borderRadius: radii['radius-lg'],
    gap: spacing['space-4'],
  },
});
