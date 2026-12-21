import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { ui } from '@/features/training/components/ui';
import { spacing, usePalette } from '@/theme/tokens';

type Props = {
  visible: boolean;
  title: string;
  keepLabel: string;
  discardLabel: string;
  onKeep: () => void;
  onDiscard: () => void;
};

/** Asks whether to throw away unsaved changes before leaving a compose screen. */
export function DiscardDialog({
  visible,
  title,
  keepLabel,
  discardLabel,
  onKeep,
  onDiscard,
}: Props) {
  const p = usePalette();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeep}>
      <View style={[styles.scrim, { backgroundColor: p.scrim }]}>
        <View
          accessibilityViewIsModal
          style={[ui.card, styles.dialog, { backgroundColor: p['surface-200'] }]}
        >
          <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
            {title}
          </Text>
          <AppAction label={keepLabel} variant="neutral" onPress={onKeep} />
          <AppAction label={discardLabel} variant="danger" onPress={onDiscard} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing['space-6'] },
  dialog: { width: '100%', maxWidth: 420 },
});
