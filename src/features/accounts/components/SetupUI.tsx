import React from 'react';
import { StyleSheet } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { radii, sizes, spacing } from '@/theme/tokens';

type SetupButtonProps = Readonly<{
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}>;

export function SetupButton({
  title,
  onPress,
  disabled = false,
  secondary = false,
}: SetupButtonProps) {
  return (
    <AppAction
      label={title}
      onPress={onPress}
      disabled={disabled}
      variant={secondary ? 'neutral' : 'primary'}
    />
  );
}

export const setupStyles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: spacing['space-4'],
    paddingTop: spacing['space-5'],
    paddingBottom: spacing['space-6'],
    gap: spacing['space-4'],
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-3'],
    gap: spacing['space-2'],
  },
  footerRow: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: spacing['space-3'],
  },
  card: { borderRadius: radii['radius-lg'], padding: spacing['space-4'], gap: spacing['space-3'] },
  field: {
    minHeight: sizes['control-height'],
    borderWidth: 1,
    borderRadius: radii['radius-md'],
    padding: spacing['space-3'],
  },
});
