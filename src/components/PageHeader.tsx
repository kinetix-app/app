import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

/** Shared sub-page header with a top back link, title row, optional leading media and right actions. */
export function PageHeader({
  title,
  subtitle,
  meta,
  backLabel,
  navigationLabel,
  onBack,
  leading,
  actions,
  onOpenTitle,
  openTitleLabel,
  titleRight,
  disabled,
  sticky = false,
}: Readonly<{
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  backLabel?: string;
  navigationLabel?: string;
  onBack?: () => void;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  onOpenTitle?: () => void;
  openTitleLabel?: string;
  titleRight?: React.ReactNode;
  disabled?: boolean;
  sticky?: boolean;
}>) {
  const p = usePalette();
  const identity = (
    <View style={{ flex: 1, minWidth: 0, gap: spacing['space-1'] }}>
      {title ? (
        <Text
          accessibilityRole="header"
          numberOfLines={onOpenTitle ? 2 : undefined}
          style={[textStyles['title-lg'], { color: p.ink }]}
        >
          {title}
        </Text>
      ) : null}
      {subtitle ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{subtitle}</Text>
      ) : null}
      {meta}
    </View>
  );

  return (
    <View
      style={[
        { gap: spacing['space-1'] },
        sticky && {
          backgroundColor: p['surface-100'],
          borderBottomWidth: 1,
          borderBottomColor: p.line,
          paddingHorizontal: spacing['space-4'],
          paddingTop: spacing['space-3'],
          paddingBottom: spacing['space-3'],
        },
      ]}
    >
      {onBack && backLabel && navigationLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          disabled={disabled}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          onPress={onBack}
          style={({ pressed }) => [
            styles.row,
            {
              alignSelf: 'flex-start',
              paddingVertical: 2,
              gap: spacing['space-1'],
              opacity: pressed || disabled ? 0.55 : 1,
            },
          ]}
        >
          <Ionicons name="chevron-back" size={18} color={p['ink-muted']} />
          <Text style={[textStyles.label, { color: p['ink-muted'] }]}>{navigationLabel}</Text>
        </Pressable>
      ) : null}
      {leading || title || subtitle || meta || actions ? (
        <View style={styles.row}>
          {leading}
          {onOpenTitle ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={openTitleLabel}
              disabled={disabled}
              onPress={onOpenTitle}
              style={({ pressed }) => [
                styles.row,
                { flex: 1, minHeight: sizes['tap-min'], opacity: pressed || disabled ? 0.55 : 1 },
              ]}
            >
              {identity}
              {titleRight}
            </Pressable>
          ) : (
            identity
          )}
          {actions}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] },
});
