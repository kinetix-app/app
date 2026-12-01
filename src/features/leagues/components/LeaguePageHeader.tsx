import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { LeagueAvatar } from './LeagueAvatar';
import { LeaguePicturePreview } from './LeaguePicturePreview';
import { leagueStyles } from './LeagueUI';

export function LeaguePageHeader({
  accountId,
  title,
  picture,
  picturePreview,
  member = false,
  subtitle,
  backLabel,
  onBack,
  onOpen,
  navigationLabel,
  onEdit,
  disabled,
  enlargePicture,
}: Readonly<{
  accountId: number;
  title: string;
  picture?: string | null;
  picturePreview?: string;
  member?: boolean;
  subtitle?: string;
  backLabel: string;
  onBack: () => void;
  onOpen?: () => void;
  navigationLabel: string;
  onEdit?: () => void;
  disabled?: boolean;
  enlargePicture?: boolean;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const [previewUri, setPreviewUri] = useState<string>();
  const closePreview = () => setPreviewUri(undefined);
  const identity = (
    <View style={{ flex: 1, minWidth: 0, gap: spacing['space-1'] }}>
      <Text
        accessibilityRole="header"
        numberOfLines={onOpen ? 2 : undefined}
        style={[textStyles['title-lg'], { color: p.ink }]}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
  return (
    <View style={{ gap: spacing['space-2'] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        disabled={disabled}
        onPress={onBack}
        style={({ pressed }) => [
          leagueStyles.row,
          {
            alignSelf: 'flex-start',
            minHeight: sizes['tap-min'],
            gap: spacing['space-1'],
            opacity: pressed || disabled ? 0.55 : 1,
          },
        ]}
      >
        <Ionicons name="chevron-back" size={18} color={p['ink-muted']} />
        <Text style={[textStyles.label, { color: p['ink-muted'] }]}>{navigationLabel}</Text>
      </Pressable>
      <View style={[leagueStyles.row, { minHeight: sizes['tap-min'] }]}>
        <LeagueAvatar
          accountId={accountId}
          name={title}
          path={picture}
          preview={picturePreview}
          member={member}
          size={44}
          onOpenPicture={enlargePicture && !disabled ? setPreviewUri : undefined}
        />
        {onOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={getTranslation(language)('leagues.viewLeagueInformationFor', {
              title,
            })}
            disabled={disabled}
            onPress={onOpen}
            style={({ pressed }) => [
              leagueStyles.row,
              { flex: 1, minHeight: sizes['tap-min'], opacity: pressed || disabled ? 0.55 : 1 },
            ]}
          >
            {identity}
            <View style={[actionStyle, { backgroundColor: p['surface-300'] }]}>
              <Ionicons name="information-circle-outline" size={17} color={p.ink} />
              <Text style={[textStyles.label, { color: p.ink }]}>
                {getTranslation(language)('leagues.info')}
              </Text>
            </View>
          </Pressable>
        ) : (
          identity
        )}
        {onEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={getTranslation(language)('leagues.editLeague')}
            disabled={disabled}
            onPress={onEdit}
            style={({ pressed }) => [
              actionStyle,
              { backgroundColor: p['brand-soft'], opacity: pressed || disabled ? 0.55 : 1 },
            ]}
          >
            <Ionicons name="pencil-outline" size={16} color={p['brand-ink']} />
            <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
              {getTranslation(language)('leagues.edit')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {previewUri && enlargePicture ? (
        <Modal animationType="fade" onRequestClose={closePreview}>
          <LeaguePicturePreview name={title} uri={previewUri} onClose={closePreview} />
        </Modal>
      ) : null}
    </View>
  );
}

const actionStyle = [
  leagueStyles.row,
  {
    minHeight: sizes['tap-min'],
    paddingHorizontal: spacing['space-3'],
    gap: spacing['space-2'],
    borderRadius: radii['radius-md'],
    flexShrink: 0,
  },
];
