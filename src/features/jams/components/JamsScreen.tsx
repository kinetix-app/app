import { getTranslation } from '@/i18n/catalog';
import { selectCopy, useLanguage } from '@/i18n/Language';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnchoredPicker } from '@/components/AnchoredPicker';
import { AppAction } from '@/components/AppAction';
import { Badge } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { trainingApi } from '@/features/training/api';
import { Failure, Loading, ui } from '@/features/training/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { jamKey, jamLinkUrl, jamsApi, jamsKey } from '../api';
import { IncomingJamInvitations } from './JamDirectInvitations';
import { jamErrorMessage, jamTime } from './JamScreen';

/** The account's recent Jams, open ones first in time order from the server. */
export function JamsScreen({
  accountId,
  active,
  onOpen,
  onBack,
}: Readonly<{
  accountId: number;
  active: boolean;
  onOpen: (jamId: number, link?: string | null) => void;
  onBack: () => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  const [selectedRoutineId, setSelectedRoutineId] = useState<number | null>(null);
  const [createError, setCreateError] = useState('');
  const busy = useRef(false);

  const jams = useQuery({
    queryKey: [...jamsKey(accountId), 'list'],
    queryFn: ({ signal }) => jamsApi.list(signal),
  });
  const routines = useQuery({
    queryKey: ['training', accountId, 'routines', 'jam-picker'],
    queryFn: ({ signal }) => trainingApi.routines(0, signal),
    retry: false,
  });

  const routineItems = routines.data?.items ?? [];
  const effectiveRoutineId =
    selectedRoutineId !== null && routineItems.some((item) => item.id === selectedRoutineId)
      ? selectedRoutineId
      : (routineItems[0]?.id ?? null);

  const createJam = useMutation({
    mutationFn: (routineId: number) => jamsApi.create(routineId),
    onSuccess: (created) => {
      cache.setQueryData(jamKey(accountId, created.jam.id), created.jam);
      void cache.invalidateQueries({ queryKey: [...jamsKey(accountId), 'list'] });
      onOpen(created.jam.id, jamLinkUrl(created.link.token));
    },
    onError: (error) => {
      setCreateError(jamErrorMessage(error, language));
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  function handleStartJam() {
    if (busy.current || createJam.isPending || effectiveRoutineId === null) return;
    busy.current = true;
    setCreateError('');
    createJam.mutate(effectiveRoutineId);
  }

  useHardwareBack(() => {
    onBack();
    return true;
  }, active);

  const pickerOptions = routineItems.map((routine) => ({
    value: routine.id as number | null,
    label: routine.name,
  }));

  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <PageHeader
        sticky
        title={t('jams.jams')}
        subtitle={t('jams.jamsExplanation')}
        onBack={onBack}
        backLabel={t('jams.backToWorkouts')}
        navigationLabel={selectCopy(language === 'es', 'Entrenos', 'Workouts')}
      />
      <FlatList
        contentContainerStyle={ui.content}
        data={jams.data?.items ?? []}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={
          <View style={styles.headerStack}>
            <SurfaceCard style={styles.startCard}>
              <Text style={[textStyles['title-md'], { color: p.ink }]}>{t('jams.startAJam')}</Text>
              <AnchoredPicker<number | null>
                selection={effectiveRoutineId}
                options={pickerOptions}
                onSelect={(value) => {
                  setSelectedRoutineId(value);
                  setCreateError('');
                }}
                labelPrefix={selectCopy(language === 'es', 'Rutina', 'Routine')}
                fallbackLabel={
                  routines.isPending
                    ? selectCopy(language === 'es', 'Cargando rutinas…', 'Loading routines…')
                    : selectCopy(
                        language === 'es',
                        'Elige una rutina para iniciar',
                        'Choose a routine',
                      )
                }
                closeLabel={selectCopy(
                  language === 'es',
                  'Cerrar selector de rutina',
                  'Close routine picker',
                )}
                icon="barbell-outline"
                disabled={createJam.isPending || pickerOptions.length === 0}
              />
              {createError ? (
                <Text
                  accessibilityRole="alert"
                  style={[textStyles['body-sm'], { color: p.danger }]}
                >
                  {createError}
                </Text>
              ) : null}
              <AppAction
                variant="primary"
                icon="people-outline"
                label={createJam.isPending ? t('jams.creatingJam') : t('jams.startAJam')}
                disabled={createJam.isPending || effectiveRoutineId === null}
                onPress={handleStartJam}
              />
            </SurfaceCard>
            <IncomingJamInvitations accountId={accountId} onJoined={(id) => onOpen(id)} />
            {jams.isPending ? <Loading /> : null}
            {jams.isError ? <Failure error={jams.error} retry={() => void jams.refetch()} /> : null}
          </View>
        }
        ListEmptyComponent={
          jams.data ? (
            <Text style={[textStyles.body, { color: p['ink-muted'] }]}>{t('jams.noJamsYet')}</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title}
            onPress={() => onOpen(item.id)}
            style={({ pressed }) => [
              styles.jamCard,
              {
                backgroundColor: p['surface-200'],
                borderColor: p.line,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <View style={styles.jamTitleRow}>
              <Text style={[textStyles['title-md'], { color: p.ink, flex: 1 }]}>{item.title}</Text>
              <Badge
                tone={item.is_open ? 'brand' : 'neutral'}
                label={
                  item.is_open ? selectCopy(language === 'es', 'Activo', 'Open') : t('jams.ended')
                }
              />
            </View>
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

const styles = StyleSheet.create({
  headerStack: { gap: spacing['space-4'] },
  startCard: { gap: spacing['space-3'] },
  jamCard: {
    padding: spacing['space-4'],
    borderRadius: radii['radius-lg'],
    borderWidth: 1,
    gap: spacing['space-2'],
  },
  jamTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
});
