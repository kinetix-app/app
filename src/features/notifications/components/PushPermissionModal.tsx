import React from 'react';
import { Modal, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { useTranslation } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';

export function PushPermissionModal({
  visible,
  blocked,
  pending,
  onConfirm,
  onOpenSettings,
  onDismiss,
}: Readonly<{
  visible: boolean;
  blocked: boolean;
  pending: boolean;
  onConfirm: () => void;
  onOpenSettings: () => void;
  onDismiss: () => void;
}>) {
  const p = usePalette();
  const t = useTranslation();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      {visible ? (
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            padding: spacing['space-6'],
            backgroundColor: p.scrim,
          }}
        >
          <View
            accessibilityViewIsModal
            style={{
              width: '100%',
              maxWidth: 420,
              borderRadius: radii['radius-lg'],
              padding: spacing['space-5'],
              gap: spacing['space-4'],
              backgroundColor: p['surface-200'],
              borderWidth: 1,
              borderColor: p['line-strong'],
            }}
          >
            <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
              {t('pushNotifications.promptTitle')}
            </Text>
            <Text style={[textStyles['body-md'], { color: p['ink-muted'] }]}>
              {blocked ? t('pushNotifications.blockedBody') : t('pushNotifications.promptBody')}
            </Text>
            <View style={{ gap: spacing['space-3'] }}>
              <Button
                title={
                  blocked
                    ? t('pushNotifications.openSettingsAction')
                    : t('pushNotifications.enableAction')
                }
                disabled={pending}
                onPress={blocked ? onOpenSettings : onConfirm}
              />
              <Button
                title={t('pushNotifications.notNowAction')}
                secondary
                disabled={pending}
                onPress={onDismiss}
              />
            </View>
          </View>
        </View>
      ) : null}
    </Modal>
  );
}
