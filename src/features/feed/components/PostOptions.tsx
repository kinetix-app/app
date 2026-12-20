import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useQueryClient } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { ui } from '@/features/training/components/ui';
import type { SharedWorkoutSeed } from '@/features/training/sessionDraft';
import { ApiError } from '@/services/apiClient';
import { usePalette } from '@/theme/tokens';
import { feedApi } from '../api';
import type { Post, WorkoutTemplate } from '../schemas';

export type WorkoutActions = Readonly<{
  activeDraft: boolean;
  expandedDraft: boolean;
  available: boolean;
  start: (seed: SharedWorkoutSeed) => Promise<boolean>;
  resume: () => void;
}>;

function workoutError(error: unknown, language: 'en' | 'es') {
  if (error instanceof ApiError && error.status === 404)
    return getTranslation(language)('feed.thisSharedWorkoutIsNoLongerAvailable');
  return getTranslation(language)('feed.couldNotLoadThisWorkoutTryAgain');
}

function startError(language: 'en' | 'es') {
  return getTranslation(language)('feed.couldNotStartThisWorkoutTryAgain');
}

export function PostOptions({
  post,
  onClose,
  onEdit,
  onDelete,
  workoutActions,
}: Readonly<{
  post: Post;
  onClose: () => void;
  onEdit: (post: Post) => void;
  onDelete: (post: Post) => void;
  workoutActions?: WorkoutActions;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const queryClient = useQueryClient();
  const [template, setTemplate] = useState<WorkoutTemplate | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function perform(accepted?: WorkoutTemplate) {
    if (!workoutActions?.available || workoutActions.activeDraft || busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      let workout = accepted ?? (await feedApi.workoutTemplate(post.id));
      setTemplate(workout);
      const needsSavePrompt = Boolean(workout.unsaved_custom_exercises?.length);
      const needsSkipPrompt = Boolean(workout.skipped_exercises.length);
      if (!workout.exercises.length || (!accepted && (needsSavePrompt || needsSkipPrompt))) {
        return;
      }
      if (accepted && needsSavePrompt) {
        workout = await feedApi.saveTemplateExercises(post.id);
        setTemplate(workout);
        void queryClient.invalidateQueries({ queryKey: ['training'] });
      }
      if (await workoutActions.start(workout)) onClose();
      else setError(startError(language));
    } catch (error_) {
      setError(workoutError(error_, language));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function close() {
    if (!busy.current) onClose();
  }

  if (workoutActions?.expandedDraft) return null;

  return (
    <AppDialog
      title={getTranslation(language)('feed.postOptions')}
      busy={pending}
      onClose={close}
    >
      <ScrollView contentContainerStyle={ui.gap}>
        {post.is_mine ? (
          <AppAction
            variant="neutral"
            icon="pencil-outline"
            label={getTranslation(language)('feed.editPost')}
            disabled={pending}
            onPress={() => onEdit(post)}
          />
        ) : null}
        {post.workout && workoutActions ? (
          <PerformAction
            mine={post.is_mine}
            activeDraft={workoutActions.activeDraft}
            disabled={!workoutActions.available || pending}
            template={template}
            onPerform={(accepted) => void perform(accepted)}
            onResume={() => {
              onClose();
              workoutActions.resume();
            }}
          />
        ) : null}
        {pending ? (
          <Text accessibilityRole="progressbar" style={{ color: p['ink-muted'] }}>
            {getTranslation(language)('feed.startingWorkout')}
          </Text>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            {error}
          </Text>
        ) : null}
        {post.is_mine ? (
          <AppAction
            variant="danger"
            icon="trash-outline"
            label={getTranslation(language)('feed.deletePost')}
            disabled={pending}
            onPress={() => onDelete(post)}
          />
        ) : null}
        <View>
          <AppAction
            variant="neutral"
            icon="close-outline"
            label={getTranslation(language)('feed.close')}
            disabled={pending}
            onPress={close}
          />
        </View>
      </ScrollView>
    </AppDialog>
  );
}

function PerformAction({
  mine,
  activeDraft,
  disabled,
  template,
  onPerform,
  onResume,
}: Readonly<{
  mine: boolean;
  activeDraft: boolean;
  disabled: boolean;
  template: WorkoutTemplate | null;
  onPerform: (accepted?: WorkoutTemplate) => void;
  onResume: () => void;
}>) {
  const language = useLanguage();
  const p = usePalette();
  if (activeDraft) {
    return (
      <>
        <Text style={{ color: p.ink }}>
          {getTranslation(language)('feed.youAlreadyHaveAnActiveWorkout')}
        </Text>
        <AppAction
          variant="primary"
          icon="play-outline"
          label={getTranslation(language)('feed.resumeActiveWorkout')}
          disabled={disabled}
          onPress={onResume}
        />
      </>
    );
  }
  if (template && !template.exercises.length) {
    return (
      <Text accessibilityRole="alert" style={{ color: p.ink }}>
        {getTranslation(language)('feed.noneOfTheExercisesInThisWorkout')}
      </Text>
    );
  }
  const unsavedCustom = template?.unsaved_custom_exercises ?? [];
  const skipped = template?.skipped_exercises ?? [];
  if (unsavedCustom.length || skipped.length) {
    return (
      <>
        {unsavedCustom.length ? (
          <Text style={{ color: p.ink }}>
            {getTranslation(language)('feed.customExercisesWillBeSaved')}:{' '}
            {unsavedCustom.map((item) => item.name).join(', ')}.
          </Text>
        ) : null}
        {skipped.length ? (
          <Text style={{ color: p.ink }}>
            {getTranslation(language)('feed.theseExercisesWillBeSkipped')}: {skipped.join(', ')}.
          </Text>
        ) : null}
        <AppAction
          variant="primary"
          icon="play-outline"
          label={getTranslation(language)(
            unsavedCustom.length ? 'feed.saveAndStartWorkout' : 'feed.startAvailableExercises',
          )}
          disabled={disabled}
          onPress={() => onPerform(template ?? undefined)}
        />
      </>
    );
  }
  return (
    <AppAction
      variant="primary"
      icon="play-outline"
      label={performTitle(mine, language)}
      disabled={disabled}
      onPress={() => onPerform()}
    />
  );
}

function performTitle(mine: boolean, language: 'en' | 'es') {
  if (mine) return getTranslation(language)('feed.performAgain');
  return getTranslation(language)('feed.performWorkout');
}
