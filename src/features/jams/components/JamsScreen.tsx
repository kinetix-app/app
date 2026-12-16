import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Failure, IconButton, Loading, ui } from '@/features/training/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { jamsApi, jamsKey } from '../api';
import { IncomingJamInvitations } from './JamDirectInvitations';
import { jamTime } from './JamScreen';

/** The account's recent Jams, open ones first in time order from the server. */
export function JamsScreen({
  accountId,
  active,
  onOpen,
  onBack,
}: Readonly<{
  accountId: number;
  active: boolean;
  onOpen: (jamId: number) => void;
  onBack: () => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const jams = useQuery({
    queryKey: [...jamsKey(accountId), 'list'],
    queryFn: ({ signal }) => jamsApi.list(signal),
  });
  useHardwareBack(() => {
    onBack();
    return true;
  }, active);
  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <FlatList
        contentContainerStyle={ui.content}
        data={jams.data?.items ?? []}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={
          <View style={ui.gap}>
            <View style={ui.row}>
              <IconButton icon="arrow-left" label={t('jams.backToWorkouts')} onPress={onBack} />
              <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
                {t('jams.jams')}
              </Text>
            </View>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('jams.jamsExplanation')}
            </Text>
            <IncomingJamInvitations accountId={accountId} onJoined={onOpen} />
            {jams.isPending ? <Loading /> : null}
            {jams.isError ? <Failure error={jams.error} retry={() => void jams.refetch()} /> : null}
          </View>
        }
        ListEmptyComponent={
          jams.data ? (
            <Text style={{ color: p['ink-muted'] }}>{t('jams.noJamsYet')}</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title}
            onPress={() => onOpen(item.id)}
            style={({ pressed }) => ({
              padding: spacing['space-4'],
              borderRadius: radii['radius-lg'],
              backgroundColor: p['surface-200'],
              gap: spacing['space-1'],
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={[textStyles['title-md'], { color: p.ink }]}>{item.title}</Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {item.is_open
                ? t('jams.openUntil', { value1: jamTime(item.expires_at, language) })
                : t('jams.ended')}
              {' · '}
              {t('jams.participants', { count: item.participant_count })}
              {' · '}
              {t('jams.createdBy', { value1: item.creator.display_name ?? '—' })}
            </Text>
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing['space-3'] }} />}
      />
    </SafeAreaView>
  );
}
