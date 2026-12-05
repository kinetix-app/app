import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { Feather } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { trainingApi } from '../api';
import { cardioInput, cardioValues } from '../cardio';
import { sessionUpdateSchema, type CompletedSession, type SessionUpdateInput } from '../schemas';
import { formatElapsedDuration } from '../workoutFormat';
import { ExerciseDetails } from './ExerciseDetails';
import { ExercisePicker } from './ExercisePicker';
import { Button, IconButton, ui } from './ui';
import { ClosedRoundTooltipBanner } from './WorkoutDetail';
import {
  DiscardEditsModal,
  EditableExercisesList,
  EditableTitleField,
  emptyDraftSet,
  setWeightInput,
  useDiscardBackHandler,
  type EditableDraftExercise,
} from './WorkoutFormShared';

type Draft = {
  title: string;
  exercises: EditableDraftExercise[];
};

export function CompletedWorkoutEditor({
  accountId,
  session,
  onSaved,
  onClose,
}: Readonly<{
  accountId: number;
  session: CompletedSession;
  onSaved: (updated: CompletedSession) => void;
  onClose: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const cache = useQueryClient();
  const [editingSlot, setEditingSlot] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const elapsedSeconds = Math.max(
    0,
    Math.floor((Date.parse(session.ended_at) - Date.parse(session.started_at)) / 1000),
  );

  const { control, handleSubmit, formState, setError, clearErrors, getValues } = useForm<Draft>({
    defaultValues: {
      title: session.title,
      exercises: session.exercises.map((slot) => ({
        exercise: slot.exercise,
        sets: slot.sets.map((set) => ({
          reps: set.reps === null ? '' : String(set.reps),
          weight: set.weight_kg === null ? '' : Number(set.weight_kg).toFixed(2),
          unit: 'kg' as const,
          canonicalWeight: set.weight_kg ?? undefined,
          ...cardioValues(set.duration_seconds, set.distance_km),
        })),
      })),
    },
  });

  const { fields, append, remove, move } = useFieldArray({
    control,
    name: 'exercises',
  });

  const isDirty = formState.isDirty;

  const save = useMutation({
    mutationFn: (input: SessionUpdateInput) => trainingApi.updateSession(session.id, input, 'kg'),
    retry: false,
    onSuccess: async (updated) => {
      cache.setQueryData(['training', accountId, 'session', session.id, 'kg'], updated);
      await Promise.all([
        cache.invalidateQueries({
          queryKey: ['training', accountId],
          predicate: (query) =>
            !(
              query.queryKey[2] === 'session' &&
              query.queryKey[3] === session.id &&
              query.queryKey[4] === 'kg'
            ),
        }),
        cache.invalidateQueries({ queryKey: ['leagues', accountId] }),
        cache.invalidateQueries({ queryKey: ['feed', accountId] }),
      ]);
      if (alive.current) onSaved(updated);
    },
  });

  function cancel() {
    if (save.isPending) return;
    if (isDirty) setDiscard(true);
    else onClose();
  }

  useDiscardBackHandler({
    alive,
    pending: save.isPending,
    isDirty,
    onPromptDiscard: () => setDiscard(true),
    onClose,
  });

  const submit = handleSubmit((values) => {
    clearErrors('root');
    const hasSet = values.exercises.some((slot) => slot.sets.length > 0);
    if (!values.exercises.length || !hasSet) {
      setError('root', { message: t('training.recordAtLeastOneSet') });
      return;
    }
    const parsed = sessionUpdateSchema.safeParse({
      title: values.title,
      exercises: values.exercises.map((slot) => ({
        exercise_id: slot.exercise.id,
        sets: slot.sets.map((set) =>
          slot.exercise.activity_type === 'cardio'
            ? cardioInput(set)
            : { reps: Number(set.reps), ...setWeightInput(set) },
        ),
      })),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues.find(
        (item) => item.path[0] === 'exercises' && typeof item.path[1] === 'number',
      );
      if (issue && typeof issue.path[1] === 'number') {
        setEditingSlot(fields[issue.path[1]]?.id ?? null);
      }
      setError('root', {
        message: parsed.error.issues[0]?.message ?? t('training.checkTheWorkoutFields'),
      });
      return;
    }
    save.mutate(parsed.data);
  });

  const disabled = save.isPending || dragging;
  const modalOpen = discard || picker || detailId !== null;

  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <KeyboardAvoidingView
        style={ui.screen}
        aria-hidden={modalOpen}
        accessibilityElementsHidden={modalOpen}
        importantForAccessibility={modalOpen ? 'no-hide-descendants' : 'auto'}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { borderBottomColor: p.line }]}>
          <View style={[styles.frame, ui.row, styles.headerContent]}>
            <IconButton
              icon="arrow-left"
              label={t('training.backToWorkoutDetail')}
              onPress={cancel}
              disabled={disabled}
            />
            <Text accessibilityRole="header" style={[ui.heading, styles.fill, { color: p.ink }]}>
              {t('training.editWorkout')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('training.saveWorkout')}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => void submit()}
              style={({ pressed }) => ({
                minHeight: sizes['tap-min'],
                minWidth: sizes['tap-min'],
                justifyContent: 'center',
                alignItems: 'center',
                opacity: disabled || pressed ? 0.55 : 1,
              })}
            >
              <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
                {save.isPending ? t('training.saving_444c23') : t('training.save_5bd05a')}
              </Text>
            </Pressable>
          </View>
        </View>

        <EditableExercisesList
          testID="workout-edit-exercises"
          control={control}
          fields={fields}
          editingSlot={editingSlot}
          setEditingSlot={setEditingSlot}
          setDetailId={setDetailId}
          setPicker={setPicker}
          setDragging={setDragging}
          move={move}
          remove={remove}
          pending={save.isPending}
          disabled={disabled}
          contentStyle={styles.frame}
          rootError={formState.errors.root?.message}
          saveError={save.isError ? save.error : null}
          header={
            <View style={ui.gap}>
              <EditableTitleField
                control={control}
                name="title"
                label={t('training.workoutTitle')}
                placeholder={t('training.workoutTitle')}
                emptyMessage={t('training.enterAWorkoutTitle')}
                disabled={disabled}
              />
              <View
                testID="workout-edit-duration"
                style={[styles.durationRow, { backgroundColor: p['surface-200'] }]}
              >
                <Feather name="clock" size={16} color={p['ink-muted']} accessible={false} />
                <Text style={[textStyles.label, styles.tabular, { color: p.ink }]}>
                  {formatElapsedDuration(elapsedSeconds)}
                </Text>
                <Text style={[textStyles['body-sm'], styles.fill, { color: p['ink-muted'] }]}>
                  {t('training.durationIsPreserved')}
                </Text>
              </View>
              {session.has_closed_league_round ? <ClosedRoundTooltipBanner /> : null}
              <Text style={[textStyles['label-sm'], { color: p['ink-muted'] }]}>
                {t('training.exercises_3f75d2').toUpperCase()} · {fields.length}
              </Text>
            </View>
          }
          footerExtra={
            <Button
              title={t('training.cancel_a25d0b')}
              onPress={cancel}
              disabled={disabled}
              secondary
            />
          }
        />
      </KeyboardAvoidingView>

      {picker ? (
        <ExercisePicker
          accountId={accountId}
          onClose={() => setPicker(false)}
          maxSelection={500 - getValues('exercises').length}
          onSelect={(exercises) => {
            const available = exercises.slice(0, 500 - getValues('exercises').length);
            append(available.map((exercise) => ({ exercise, sets: [emptyDraftSet('kg')] })));
            return available.map((exercise) => exercise.id);
          }}
        />
      ) : null}

      {detailId !== null ? (
        <ExerciseDetails
          accountId={accountId}
          exerciseId={detailId}
          onClose={() => setDetailId(null)}
        />
      ) : null}

      <DiscardEditsModal
        visible={discard}
        testID="discard-workout-edit-backdrop"
        onKeepEditing={() => setDiscard(false)}
        onDiscard={onClose}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  fill: { flex: 1, minWidth: 0 },
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  headerContent: {
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-3'],
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
    padding: spacing['space-3'],
    borderRadius: radii['radius-md'],
  },
  tabular: { fontVariant: ['tabular-nums'] },
});
