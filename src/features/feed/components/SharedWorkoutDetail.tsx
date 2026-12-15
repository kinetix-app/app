import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonAvatar } from '@/features/friends/components/PersonAvatar';
import { trainingApi } from '@/features/training/api';
import { CompletedWorkoutEditor } from '@/features/training/components/CompletedWorkoutEditor';
import { ExerciseDetails } from '@/features/training/components/ExerciseDetails';
import { Failure, IconButton, Loading, ui } from '@/features/training/components/ui';
import {
  WorkoutDetail,
  type WorkoutDetailData,
} from '@/features/training/components/WorkoutDetail';
import { spacing, usePalette } from '@/theme/tokens';
import { feedApi } from '../api';
import { authorName } from '../format';
import type { Post, WorkoutDetail as PostWorkout } from '../schemas';
import { CollaboratorPager } from './CollaboratorPager';

export function SharedWorkoutDetail({
  accountId,
  post,
  onBack,
}: Readonly<{ accountId: number; post: Post; onBack: () => void }>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const [editing, setEditing] = useState(false);
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(null);
  // A collaborative Jam post pages through each participant's own workout, author first.
  const collaborative = Boolean(post.workout?.jam?.partners.length);
  const [page, setPage] = useState(0);
  const detail = useQuery({
    queryKey: ['feed', accountId, 'workout', post.id],
    queryFn: ({ signal }) => feedApi.workout(post.id, signal),
    select: sharedDetail,
    enabled: !collaborative,
  });
  const collaborators = useQuery({
    queryKey: ['feed', accountId, 'collaborator-workouts', post.id],
    queryFn: ({ signal }) => feedApi.collaboratorWorkouts(post.id, signal),
    enabled: collaborative,
  });
  const people = collaborators.data?.items ?? [];
  const shown = people[Math.min(page, people.length - 1)];
  const current = collaborative
    ? {
        workout: shown ? sharedDetail(shown.workout) : undefined,
        person: shown?.person ?? post.author,
        isAuthor: shown?.is_author ?? true,
        error: collaborators.error,
        retry: () => void collaborators.refetch(),
      }
    : {
        workout: detail.isSuccess ? detail.data : undefined,
        person: post.author,
        isAuthor: true,
        error: detail.error,
        retry: () => void detail.refetch(),
      };
  const sessionId = post.workout?.session_id ?? null;
  // Only the author's own workout on their own post can be edited here.
  const canEdit = Boolean(post.is_mine && sessionId !== null && current.isAuthor);
  const editableSession = useQuery({
    queryKey: ['training', accountId, 'session', sessionId, 'kg'],
    queryFn: ({ signal }) => trainingApi.session(sessionId!, 'kg', signal),
    enabled: editing && canEdit,
  });

  if (editing && canEdit) {
    if (editableSession.isSuccess) {
      return (
        <CompletedWorkoutEditor
          accountId={accountId}
          session={editableSession.data}
          onSaved={() => setEditing(false)}
          onClose={() => setEditing(false)}
        />
      );
    }
    return (
      <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
        <View style={[styles.header, { borderBottomColor: p.line }]}>
          <View style={[styles.frame, ui.row, styles.headerContent]}>
            <IconButton
              icon="arrow-left"
              label={t('training.backToWorkoutDetail')}
              onPress={() => setEditing(false)}
            />
            <Text accessibilityRole="header" style={[ui.heading, styles.fill, { color: p.ink }]}>
              {t('training.editWorkout')}
            </Text>
          </View>
        </View>
        <View style={[styles.frame, styles.body]}>
          {editableSession.isError ? (
            <Failure error={editableSession.error} retry={() => void editableSession.refetch()} />
          ) : (
            <Loading />
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <>
      <WorkoutDetail
        workout={current.workout}
        author={{
          name: authorName(current.person.display_name),
          avatar: <PersonAvatar accountId={accountId} person={current.person} />,
        }}
        error={current.error}
        onRetry={current.retry}
        onBack={onBack}
        backLabel={t('feed.backToFeed')}
        onEdit={canEdit && current.workout ? () => setEditing(true) : undefined}
        onSelectExercise={setSelectedExerciseId}
        pager={
          people.length > 1 ? (
            <CollaboratorPager
              accountId={accountId}
              items={people}
              index={Math.min(page, people.length - 1)}
              onChange={setPage}
            />
          ) : undefined
        }
      />
      {selectedExerciseId !== null ? (
        <ExerciseDetails
          accountId={accountId}
          exerciseId={selectedExerciseId}
          onClose={() => setSelectedExerciseId(null)}
        />
      ) : null}
    </>
  );
}

function sharedDetail(workout: PostWorkout): WorkoutDetailData {
  return {
    title: workout.title,
    startedAt: workout.started_at,
    endedAt: workout.ended_at,
    volumeKg: workout.total_volume_kg,
    reps: workout.total_reps,
    exercises: workout.detailed_exercises.map((exercise, position) => ({
      id: `${exercise.exercise_id}-${position}`,
      exerciseId: exercise.exercise_id,
      name: exercise.name,
      imageUrl: exercise.image_url ?? null,
      sets: exercise.sets,
    })),
  };
}

const styles = StyleSheet.create({
  frame: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  fill: { flex: 1, minWidth: 0 },
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  headerContent: {
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-3'],
  },
  body: { padding: spacing['space-4'] },
});
