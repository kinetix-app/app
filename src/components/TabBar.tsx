import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AnimatedTextSelector } from '@/components/AnimatedTextSelector';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { spacing, usePalette } from '@/theme/tokens';

export type TabOption<Value extends string> = Readonly<{
  value: Value;
  label: string;
}>;

export function TabBar<Value extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  equalWidth = true,
  reduceMotion,
  style,
}: Readonly<{
  options: readonly TabOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  accessibilityLabel?: string;
  equalWidth?: boolean;
  reduceMotion?: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const p = usePalette();
  const systemReducedMotion = useReducedMotion();
  const resolvedReduceMotion = reduceMotion ?? systemReducedMotion;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.bar, { borderBottomColor: p.line }, style]}
    >
      {options.map((option) => (
        <AnimatedTextSelector
          key={option.value}
          label={option.label}
          selected={option.value === value}
          role="tab"
          equalWidth={equalWidth}
          reduceMotion={resolvedReduceMotion}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
    borderBottomWidth: 1,
  },
});
