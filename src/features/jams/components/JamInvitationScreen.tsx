import { getTranslation } from '@/i18n/catalog';
import { selectCopy, useLanguage } from '@/i18n/Language';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PersonAvatar } from '@/features/friends';
import { Loading, ui } from '@/features/training/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { textStyles, usePalette } from '@/theme/tokens';
import { jamKey, jamsApi, jamsKey } from '../api';
import { jamErrorMessage, jamTime } from './JamScreen';

/** What a Jam link opens: confirm before joining; joining never starts a workout. */
export function JamInvitationScreen({
  accountId,
  token,
  active,
  onJoined,
  onBack,
}: Readonly<{
  accountId: number;
  token: string;
  active: boolean;
  onJoined: (jamId: number) => void;
  onBack: () => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  const preview = useQuery({
    queryKey: [...jamsKey(accountId), 'invitation', token],
    queryFn: ({ signal }) => jamsApi.preview(token, signal),
    retry: false,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);

  useHardwareBack(() => {
    onBack();
    return true;
  }, active);

  async function join() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const jam = await jamsApi.join(token);
      cache.setQueryData(jamKey(accountId, jam.id), jam);
      void cache.invalidateQueries({ queryKey: [...jamsKey(accountId), 'list'] });
      onJoined(jam.id);
    } catch (error_) {
      setError(jamErrorMessage(error_, language));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const data = preview.data;
  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <PageHeader
        sticky
        title={t('jams.joinAJam')}
        onBack={onBack}
        backLabel={t('jams.backToWorkouts')}
        navigationLabel={selectCopy(language === 'es', 'Entrenos', 'Workouts')}
      />
      <ScrollView contentContainerStyle={ui.content}>
        {preview.isPending ? <Loading /> : null}
        {preview.isError ? (
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            {jamErrorMessage(preview.error, language)}
          </Text>
        ) : null}
        {data ? (
          <SurfaceCard>
            <View style={ui.row}>
              <PersonAvatar accountId={accountId} person={data.creator} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={[textStyles['title-md'], { color: p.ink }]}>{data.title}</Text>
                <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                  {t('jams.invitedBy', { value1: data.creator.display_name ?? '—' })}
                </Text>
              </View>
            </View>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('jams.participants', { count: data.participant_count })}
              {' · '}
              {t('jams.openUntil', { value1: jamTime(data.expires_at, language) })}
            </Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('jams.joiningDoesNotStartAWorkout')}
            </Text>
            {error ? (
              <Text accessibilityRole="alert" style={{ color: p.danger }}>
                {error}
              </Text>
            ) : null}
            {data.already_joined ? (
              <AppAction
                variant="primary"
                icon="open-outline"
                label={t('jams.openJam')}
                onPress={() => onJoined(data.jam_id)}
              />
            ) : (
              <AppAction
                variant="positive"
                icon="people-outline"
                label={pending ? t('jams.joining') : t('jams.joinJam')}
                disabled={pending}
                onPress={() => void join()}
              />
            )}
          </SurfaceCard>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
