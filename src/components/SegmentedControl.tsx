import Ionicons from '@expo/vector-icons/Ionicons';
import React, { type ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

export type SegmentedOption<Value extends string> = Readonly<{
  value: Value;
  label: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
}>;

export function SegmentedControl<Value extends string>({
  options,
  value,
  onChange,
  disabled = false,
  accessibilityLabel,
}: Readonly<{
  options: readonly SegmentedOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}>) {
  const p = usePalette();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing['space-1'],
        padding: spacing['space-1'],
        borderRadius: radii['radius-md'],
        backgroundColor: p['surface-300'],
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const foreground = selected ? p['brand-ink'] : p['ink-muted'];
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: sizes['tap-min'],
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing['space-1'],
              paddingHorizontal: spacing['space-2'],
              borderRadius: radii['radius-sm'],
              borderWidth: 1,
              borderColor: selected ? p.brand : 'transparent',
              backgroundColor: selected ? p['brand-soft'] : 'transparent',
              opacity: disabled || pressed ? 0.55 : 1,
            })}
          >
            {option.icon ? <Ionicons name={option.icon} size={16} color={foreground} /> : null}
            <Text style={[textStyles.label, { color: foreground, flexShrink: 1 }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
