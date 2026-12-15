import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import type { ImagePickerAsset } from 'expo-image-picker';
import React from 'react';
import { Text, View } from 'react-native';
import { useSingleImagePicker } from '@/hooks/useSingleImagePicker';
import { textStyles, usePalette } from '@/theme/tokens';
import { LeagueAvatar } from './LeagueAvatar';
import { LeagueIconButton, leagueStyles } from './LeagueUI';
import { pickLeaguePicture } from './leaguePicture';

export type LeaguePictureDraft = ImagePickerAsset | null | undefined;

export function LeaguePictureEditor({
  accountId,
  name,
  path,
  draft,
  onChange,
  onBusy,
  disabled = false,
}: Readonly<{
  accountId: number;
  name: string;
  path?: string | null;
  draft: LeaguePictureDraft;
  onChange: (draft: LeaguePictureDraft) => void;
  onBusy: (busy: boolean) => void;
  disabled?: boolean;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const visiblePath = draft === null ? null : path;
  const hasPicture = Boolean(draft || visiblePath);
  const { pending, error, choose, clearError } = useSingleImagePicker({
    disabled,
    onBusy,
    onSelect: onChange,
    pick: () => pickLeaguePicture(language),
    fallbackError: t('socialAdditional.couldNotOpenYourPhotosTry_1be001'),
  });
  return (
    <View style={leagueStyles.section}>
      <View style={leagueStyles.row}>
        <LeagueAvatar
          accountId={accountId}
          name={name || t('socialAdditional.league_5e61e1')}
          path={visiblePath}
          preview={draft?.uri}
          size={64}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[textStyles.label, { color: p.ink }]}>
            {t('socialAdditional.leaguePicture_116b57')}
          </Text>
          {pending ? (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('socialAdditional.openingPhotos_6e286d')}
            </Text>
          ) : null}
        </View>
        {hasPicture ? (
          <LeagueIconButton
            label={t('socialAdditional.removeLeaguePicture_6ae4dc')}
            icon="trash-outline"
            disabled={pending || disabled}
            onPress={() => {
              clearError();
              onChange(null);
            }}
          />
        ) : null}
        <LeagueIconButton
          label={
            hasPicture
              ? t('socialAdditional.replaceLeaguePicture_c971dd')
              : t('socialAdditional.chooseLeaguePicture_387e38')
          }
          icon="image-outline"
          disabled={pending || disabled}
          onPress={() => {
            void choose();
          }}
        />
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
