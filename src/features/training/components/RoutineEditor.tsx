import { getTranslation } from '@/i18n/catalog';
import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/i18n/Language';
import { cardioInput, cardioValues } from '../cardio';
import { useForm, Controller, useFieldArray } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { KeyboardAvoidingView, Platform, Text, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TextField } from '@/components/TextField';
import { sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { trainingApi } from '../api';
import { ExerciseDetails } from './ExerciseDetails';
import { ExercisePicker } from './ExercisePicker';
import { routineInputSchema, type Routine, type RoutineInput } from '../schemas';
import { IconButton, ui } from './ui';
import {
  DiscardEditsModal,
  EditableExercisesList,
  EditableTitleField,
  setWeightInput,
  useDiscardBackHandler,
  type EditableDraftExercise,
} from './WorkoutFormShared';

type Draft = { name: string; notes: string; exercises: EditableDraftExercise[] };

export function RoutineEditor({
  accountId,
  routine,
  onSaved,
  onClose,
}: Readonly<{
  accountId: number;
  routine?: Routine;
  onSaved: (value: Routine) => void;
  onClose: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const [editingSlot, setEditingSlot] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const alive = useRef(true);
  const [notesOpen, setNotesOpen] = useState(Boolean(routine?.notes));
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const { control, handleSubmit, formState, setError, getValues } = useForm<Draft>({
    defaultValues: {
      name: routine?.name ?? '',
      notes: routine?.notes ?? '',
      exercises:
        routine?.exercises.map((slot) => ({
          slotId: slot.id,
          exercise: slot.exercise,
          sets: slot.default_sets.map((set) => ({
            reps: set.reps === null ? '' : String(set.reps),
            weight: set.weight_kg === null ? '' : Number(set.weight_kg).toFixed(2),
            unit: 'kg' as const,
            canonicalWeight: set.weight_kg ?? undefined,
            legacy:
              slot.exercise.activity_type === 'cardio' &&
              (set.duration_seconds === null || set.distance_km === null),
            legacyCardio: cardioValues(set.duration_seconds, set.distance_km),
            ...cardioValues(set.duration_seconds, set.distance_km),
          })),
        })) ?? [],
    },
  });
  const { fields, append, remove, move } = useFieldArray({
    control,
    name: 'exercises',
  });
  const isDirty = formState.isDirty;
  const save = useMutation({
    mutationFn: async (input: RoutineInput) => {
      if (!routine) {
        const form = new FormData();
        form.append('content', JSON.stringify(input));
        return trainingApi.create(form);
      }
      return trainingApi.save(input, routine.id);
    },
    retry: false,
    onSuccess: (result) => {
      if (alive.current) onSaved(result);
    },
  });
  function close() {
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
    const parsed = routineInputSchema.safeParse({
      name: values.name,
      notes: values.notes.trim() || null,
      exercises: values.exercises.map((slot) => ({
        ...(slot.slotId === undefined ? {} : { id: slot.slotId }),
        exercise_id: slot.exercise.id,
        ...(preserveLegacySets(slot, routine)
          ? {}
          : {
              sets: slot.sets.map((set) =>
                slot.exercise.activity_type === 'cardio'
                  ? cardioInput(set)
                  : { reps: Number(set.reps), ...setWeightInput(set) },
              ),
            }),
      })),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues.find(
        (issue) => issue.path[0] === 'exercises' && typeof issue.path[1] === 'number',
      );
      if (issue && typeof issue.path[1] === 'number')
        setEditingSlot(fields[issue.path[1]]?.id ?? null);
      setError('root', {
        message:
          parsed.error.issues[0]?.message ??
          getTranslation(language)('training.checkTheRoutineFields_d1d993'),
      });
      return;
    }
    save.mutate(parsed.data);
  });
  const disabled = save.isPending || dragging;
  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <KeyboardAvoidingView
        style={ui.screen}
        aria-hidden={discard}
        accessibilityElementsHidden={discard}
        importantForAccessibility={discard ? 'no-hide-descendants' : 'auto'}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[ui.row, { padding: spacing['space-4'] }]}>
          <IconButton
            icon="arrow-left"
            label={getTranslation(language)('training.backToRoutines_ca811d')}
            onPress={close}
            disabled={disabled}
          />
          <Text accessibilityRole="header" style={[ui.heading, { flex: 1, color: p.ink }]}>
            {routine
              ? getTranslation(language)('training.editRoutine_47c2f4')
              : getTranslation(language)('training.newRoutine_128760')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={getTranslation(language)('training.saveRoutine_043f48')}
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
              {save.isPending
                ? getTranslation(language)('training.saving_444c23')
                : getTranslation(language)('training.save_5bd05a')}
            </Text>
          </Pressable>
        </View>
        <EditableExercisesList
          testID="routine-exercises"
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
          allowLegacyCardio
          rootError={formState.errors.root?.message}
          saveError={save.isError ? save.error : null}
          header={
            <View style={ui.gap}>
              <EditableTitleField
                control={control}
                name="name"
                label={getTranslation(language)('training.routineName_ccb21b')}
                placeholder={getTranslation(language)('training.nameYourRoutine_078a84')}
                emptyMessage={getTranslation(language)('training.enterARoutineName_0a0181')}
                disabled={disabled}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  notesOpen
                    ? getTranslation(language)('training.hideRoutineNotes_95c76f')
                    : getTranslation(language)('training.addRoutineNotes_9d28ec')
                }
                accessibilityState={{ expanded: notesOpen, disabled }}
                disabled={disabled}
                onPress={() => setNotesOpen(!notesOpen)}
                style={{ minHeight: sizes['tap-min'], justifyContent: 'center' }}
              >
                <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
                  {notesOpen
                    ? getTranslation(language)('training.notesOptional_be0f4c')
                    : getTranslation(language)('training.addNotes_a2d3d1')}
                </Text>
              </Pressable>
              {notesOpen ? (
                <Controller
                  control={control}
                  name="notes"
                  rules={{
                    maxLength: {
                      value: 1000,
                      message: getTranslation(language)('training.useAtMost1000Characters_732c2d'),
                    },
                  }}
                  render={({ field, fieldState }) => (
                    <View style={ui.gap}>
                      <TextField
                        accessibilityLabel={getTranslation(language)(
                          'training.routineNotes_580086',
                        )}
                        placeholder={getTranslation(language)(
                          'training.focusRemindersOrAPlanForThis_430fdd',
                        )}
                        value={field.value}
                        onChangeText={field.onChange}
                        onBlur={field.onBlur}
                        editable={!disabled}
                        multiline
                        maxLength={1000}
                        inputStyle={{ minHeight: 64, textAlignVertical: 'top' }}
                      />
                      <Text
                        style={[
                          textStyles['body-sm'],
                          { color: p['ink-muted'], textAlign: 'right' },
                        ]}
                      >
                        {field.value.length}/1000
                      </Text>
                      {fieldState.error ? (
                        <Text accessibilityRole="alert" style={{ color: p.danger }}>
                          {fieldState.error.message}
                        </Text>
                      ) : null}
                    </View>
                  )}
                />
              ) : null}
              <Text style={{ color: p['ink-muted'], fontWeight: '700' }}>
                EXERCISES · {fields.length}
              </Text>
            </View>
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
            append(available.map((exercise) => ({ exercise, sets: [] })));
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
        testID="discard-backdrop"
        onKeepEditing={() => setDiscard(false)}
        onDiscard={onClose}
      />
    </SafeAreaView>
  );
}

function preserveLegacySets(slot: EditableDraftExercise, routine?: Routine): boolean {
  if (slot.exercise.activity_type !== 'cardio' || !slot.sets.some((set) => set.legacy))
    return false;
  const original = routine?.exercises.find((item) => item.id === slot.slotId);
  if (
    original?.exercise.id !== slot.exercise.id ||
    original.default_sets.length !== slot.sets.length
  )
    return false;
  return slot.sets.every((set, index) => {
    const old = original.default_sets[index];
    const cardio = cardioValues(old.duration_seconds, old.distance_km);
    return (
      set.reps === (old.reps === null ? '' : String(old.reps)) &&
      set.weight === (old.weight_kg === null ? '' : Number(old.weight_kg).toFixed(2)) &&
      set.distance === cardio.distance &&
      set.hours === cardio.hours &&
      set.minutes === cardio.minutes &&
      set.seconds === cardio.seconds
    );
  });
}
