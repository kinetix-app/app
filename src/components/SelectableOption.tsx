import Ionicons from '@expo/vector-icons/Ionicons';
import React, { type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

export function SelectableOption({
  title,
  description,
  selected,
  onPress,
  icon,
  disabled = false,
  compact = false,
  testID,
}: Readonly<{
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  icon?: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  compact?: boolean;
  testID?: string;
}>) {
  const p = usePalette();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        compact && styles.compact,
        {
          borderColor: selected ? p.brand : p.line,
          backgroundColor: selected ? p['brand-soft'] : p['surface-200'],
          opacity: disabled || pressed ? 0.72 : 1,
        },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.iconWrap,
            compact && styles.iconWrapCompact,
            {
              backgroundColor: selected ? p['surface-200'] : p['surface-300'],
              borderColor: selected ? p.brand : p.line,
            },
          ]}
        >
          <Ionicons
            name={icon}
            size={compact ? 18 : 20}
            color={selected ? p['brand-ink'] : p['ink-muted']}
          />
        </View>
      ) : null}
      <View style={styles.copy}>
        <Text
          numberOfLines={1}
          style={[textStyles.label, { color: selected ? p['brand-ink'] : p.ink }]}
        >
          {title}
        </Text>
        {description ? (
          <Text
            numberOfLines={compact ? 1 : 2}
            style={[textStyles['body-sm'], { color: p['ink-muted'] }]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.check,
          {
            borderColor: selected ? p.brand : p['line-strong'],
            backgroundColor: selected ? p.brand : 'transparent',
          },
        ]}
      >
        {selected ? <Ionicons name="checkmark" size={14} color={p['on-brand']} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: sizes['control-height'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-3'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
  },
  compact: {
    paddingVertical: spacing['space-2'],
    gap: spacing['space-2'],
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radii['radius-sm'],
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapCompact: {
    width: 34,
    height: 34,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
