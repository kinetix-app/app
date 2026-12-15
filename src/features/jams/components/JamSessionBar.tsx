import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { PersonAvatar } from '@/features/friends/components/PersonAvatar';
import { WorkoutExerciseResults } from '@/features/training/components/WorkoutExerciseResults';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { jamKey, jamProgressKey, jamsApi } from '../api';
import { useJamLive } from '../live';
import type { JamProgress } from '../schemas';

type Participant = JamProgress['participants'][number];

/**
 * Who is training in this Jam, shown at the top of the ongoing workout. Tap someone to see
 * what they are doing. Updates arrive over the Jam socket, with polling only as fallback.
 */
export function JamSessionBar({
  accountId,
  jamId,
}: Readonly<{ accountId: number; jamId: number }>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const live = useJamLive(accountId, jamId, true);
  const jam = useQuery({
    queryKey: jamKey(accountId, jamId),
    queryFn: ({ signal }) => jamsApi.detail(jamId, signal),
    refetchInterval: live ? false : 15000,
  });
  const progress = useQuery({
    queryKey: jamProgressKey(accountId, jamId),
    queryFn: ({ signal }) => jamsApi.progress(jamId, signal),
    refetchInterval: live ? false : 10000,
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const people: Participant[] =
    progress.data?.participants ??
    (jam.data?.participants ?? []).map((item) => ({
      person: item.person,
      status: item.finished ? 'finished' : 'joined',
      exercises: [],
    }));
  if (!people.length) return null;
  const selected = people.find((item) => item.person.id === selectedId) ?? null;
  const nameOf = (item: Participant) =>
    item.person.id === accountId ? t('jams.you') : (item.person.display_name ?? '—');

  return (
    <View
      testID="jam-session-bar"
      style={{
        gap: spacing['space-2'],
        padding: spacing['space-3'],
        borderRadius: radii['radius-lg'],
        backgroundColor: p['surface-200'],
        borderWidth: 1,
        borderColor: p.line,
      }}
    >
      <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
        {jam.data?.title ? `${t('jams.jam')} · ${jam.data.title}` : t('jams.peopleInThisJam')}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing['space-3'] }}
      >
        {people.map((item) => {
          const name = nameOf(item);
          return (
            <Pressable
              key={item.person.id}
              accessibilityRole="button"
              accessibilityLabel={`${t('jams.seeWhatIsDoing', { value1: name })}, ${statusLabel(item.status, t)}`}
              onPress={() => setSelectedId(item.person.id)}
              style={({ pressed }) => ({
                width: 64,
                alignItems: 'center',
                gap: spacing['space-1'],
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <View
                style={{
                  borderRadius: radii['radius-pill'],
                  borderWidth: 2,
                  padding: 2,
                  borderColor: statusColor(item.status, p),
                }}
              >
                <PersonAvatar accountId={accountId} person={item.person} size={40} />
              </View>
              <Text numberOfLines={1} style={[textStyles.caption, { color: p.ink }]}>
                {name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {selected ? (
        <BottomSheet
          testID="jam-person-sheet"
          title={nameOf(selected)}
          closeLabel={t('jams.closePersonTraining', { value1: nameOf(selected) })}
          onClose={() => setSelectedId(null)}
        >
          <Text style={[textStyles.label, { color: statusColor(selected.status, p) }]}>
            {statusLabel(selected.status, t)}
            {selected.exercises.length
              ? ` · ${t('jams.setsDone', { count: setCount(selected) })}`
              : ''}
          </Text>
          {selected.exercises.length ? (
            selected.exercises.map((exercise, position) => (
              <WorkoutExerciseResults
                key={`${exercise.exercise_id}-${position}`}
                position={position}
                exercise={{
                  id: `${exercise.exercise_id}-${position}`,
                  name: exercise.name,
                  imageUrl: exercise.image_url ?? null,
                  sets: exercise.sets,
                }}
              />
            ))
          ) : (
            <Text style={[textStyles.body, { color: p['ink-muted'] }]}>{t('jams.noSetsYet')}</Text>
          )}
        </BottomSheet>
      ) : null}
    </View>
  );
}

function setCount(item: Participant) {
  return item.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
}

function statusLabel(status: Participant['status'], t: ReturnType<typeof getTranslation>) {
  if (status === 'finished') return t('jams.finished');
  if (status === 'training') return t('jams.trainingNow');
  return t('jams.joined');
}

function statusColor(status: Participant['status'], p: ReturnType<typeof usePalette>) {
  if (status === 'finished') return p.success;
  if (status === 'training') return p.brand;
  return p['line-strong'];
}
