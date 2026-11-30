import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { spacing, usePalette } from '@/theme/tokens';
import React from 'react';
import { Image, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LeagueIconButton } from './LeagueUI';

export function LeaguePicturePreview({
  name,
  uri,
  onClose,
}: Readonly<{ name: string; uri: string; onClose: () => void }>) {
  const t = getTranslation(useLanguage());
  const p = usePalette();
  return (
    <SafeAreaView
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      style={{
        flex: 1,
        padding: spacing['space-3'],
        gap: spacing['space-2'],
        backgroundColor: p['surface-100'],
      }}
    >
      <View style={{ alignItems: 'flex-end' }}>
        <LeagueIconButton label={t('leagues.closeLeaguePicture')} icon="close" onPress={onClose} />
      </View>
      <Image
        accessible
        accessibilityLabel={t('leagues.enlargedLeaguePicture', { name })}
        accessibilityRole={Platform.OS === 'web' ? undefined : 'image'}
        source={{ uri }}
        resizeMode="contain"
        style={{ flex: 1, width: '100%' }}
      />
    </SafeAreaView>
  );
}
