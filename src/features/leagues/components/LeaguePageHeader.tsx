import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { PageHeader } from '@/components/PageHeader';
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
  inviteAction,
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
  inviteAction?: React.ReactNode;
  disabled?: boolean;
  enlargePicture?: boolean;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const [previewUri, setPreviewUri] = useState<string>();
  const closePreview = () => setPreviewUri(undefined);

  return (
    <View>
      <PageHeader
        title={title}
        subtitle={subtitle}
        backLabel={backLabel}
        navigationLabel={navigationLabel}
        onBack={onBack}
        disabled={disabled}
        leading={
          <LeagueAvatar
            accountId={accountId}
            name={title}
            path={picture}
            preview={picturePreview}
            member={member}
            size={44}
            onOpenPicture={enlargePicture && !disabled ? setPreviewUri : undefined}
          />
        }
        onOpenTitle={onOpen}
        openTitleLabel={
          onOpen
            ? getTranslation(language)('leagues.viewLeagueInformationFor', { title })
            : undefined
        }
        actions={
          onOpen ? (
            <View style={[leagueStyles.row, { gap: spacing['space-2'] }]}>
              {inviteAction}
              <Pressable
                accessibilityRole="button"
                disabled={disabled}
                onPress={onOpen}
                style={({ pressed }) => [
                  actionStyle,
                  { backgroundColor: p['surface-300'], opacity: pressed || disabled ? 0.55 : 1 },
                ]}
              >
                <Ionicons name="information-circle-outline" size={17} color={p.ink} />
                <Text style={[textStyles.label, { color: p.ink }]}>
                  {getTranslation(language)('leagues.info')}
                </Text>
              </Pressable>
            </View>
          ) : onEdit ? (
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
          ) : undefined
        }
      />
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
