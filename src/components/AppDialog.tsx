import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radii, shadows, spacing, textStyles, usePalette } from '@/theme/tokens';
import { IconButton } from './IconButton';

export function AppDialog({
  title,
  children,
  onClose,
  busy = false,
  maxWidth = 440,
  closeLabel,
}: Readonly<
  React.PropsWithChildren<{
    title: string;
    onClose: () => void;
    busy?: boolean;
    maxWidth?: number;
    closeLabel?: string;
  }>
>) {
  const language = useLanguage();
  const p = usePalette();
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', padding: spacing['space-4'] }}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          tabIndex={-1}
          onPress={onClose}
          disabled={busy}
          style={{ position: 'absolute', inset: 0, backgroundColor: p.scrim }}
        />
        <View
          accessibilityViewIsModal
          style={{
            alignSelf: 'center',
            width: '100%',
            maxWidth,
            maxHeight: '100%',
            padding: spacing['space-5'],
            gap: spacing['space-4'],
            borderRadius: radii['radius-xl'],
            backgroundColor: p['surface-200'],
            borderWidth: 1,
            borderColor: p.line,
            boxShadow: shadows()['shadow-pop'],
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] }}>
            <Text
              accessibilityRole="header"
              style={[textStyles['title-lg'], { flex: 1, color: p.ink }]}
            >
              {title}
            </Text>
            <IconButton
              label={
                closeLabel ??
                getTranslation(language)('socialAdditional.close_a70f59', {
                  value1: title.toLowerCase(),
                })
              }
              icon="close"
              disabled={busy}
              onPress={onClose}
            />
          </View>
          {children}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
