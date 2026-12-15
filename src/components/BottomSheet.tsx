import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radii, shadows, spacing, textStyles, usePalette } from '@/theme/tokens';
import { IconButton } from './IconButton';

/** A sheet that slides up from the bottom over a scrim; tap outside or Close to dismiss. */
export function BottomSheet({
  title,
  closeLabel,
  onClose,
  children,
  testID,
}: Readonly<
  React.PropsWithChildren<{
    title: string;
    closeLabel: string;
    onClose: () => void;
    testID?: string;
  }>
>) {
  const p = usePalette();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          tabIndex={-1}
          onPress={onClose}
          style={{ position: 'absolute', inset: 0, backgroundColor: p.scrim }}
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: 640,
            maxHeight: '80%',
            alignSelf: 'center',
            borderTopLeftRadius: radii['radius-xl'],
            borderTopRightRadius: radii['radius-xl'],
            backgroundColor: p['surface-200'],
            borderWidth: 1,
            borderBottomWidth: 0,
            borderColor: p.line,
            boxShadow: shadows()['shadow-pop'],
          }}
        >
          <SafeAreaView edges={['bottom']} style={{ flexShrink: 1 }}>
            <View style={{ alignItems: 'center', paddingTop: spacing['space-2'] }}>
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['line-strong'],
                }}
              />
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing['space-3'],
                paddingHorizontal: spacing['space-5'],
                paddingTop: spacing['space-2'],
              }}
            >
              <Text
                accessibilityRole="header"
                style={[textStyles['title-lg'], { flex: 1, color: p.ink }]}
              >
                {title}
              </Text>
              <IconButton label={closeLabel} icon="close" onPress={onClose} />
            </View>
            <ScrollView
              contentContainerStyle={{
                padding: spacing['space-5'],
                paddingTop: spacing['space-3'],
                gap: spacing['space-3'],
              }}
            >
              {children}
            </ScrollView>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}
