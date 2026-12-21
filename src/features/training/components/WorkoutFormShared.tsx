import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import React, { useEffect } from 'react';
import {
  Controller,
  useFieldArray,
  useWatch,
  type Control,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { BackHandler, Keyboard, Modal, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { TextField } from '@/components/TextField';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { cardioInput, type CardioValues } from '../cardio';
import { validWeight, type ExerciseSummary, type WeightUnit } from '../schemas';
import DraggableFlatList from './ExerciseDragList';
import { SetFields } from './SetFields';
import { Failure, ui } from './ui';
import { WorkoutExerciseCard, WorkoutExerciseSummary } from './WorkoutEditor';

export type EditableDraftSet = CardioValues & {
  reps: string;
  weight: string;
  unit: WeightUnit;
  canonicalWeight?: string;
  legacy?: boolean;
  legacyCardio?: CardioValues;
};

export type EditableDraftExercise = {
  slotId?: number;
  exercise: ExerciseSummary;
  sets: EditableDraftSet[];
};

export type ExercisesFormValues = FieldValues & {
  exercises: EditableDraftExercise[];
};

export function emptyDraftSet(unit: WeightUnit = 'kg'): EditableDraftSet {
  return { reps: '', weight: '', unit };
}

export function setWeightInput(set: EditableDraftSet) {
  if (set.canonicalWeight !== undefined) return { weight_kg: set.canonicalWeight };
  if (set.unit === 'kg') return { weight_kg: set.weight };
  return { weight: { value: set.weight, unit: set.unit } };
}

export function unchangedLegacyCardio(set: EditableDraftSet): boolean {
  const original = set.legacyCardio;
  return Boolean(
    set.legacy &&
    original &&
    set.distance === original.distance &&
    set.hours === original.hours &&
    set.minutes === original.minutes &&
    set.seconds === original.seconds,
  );
}

function SetSummary<T extends ExercisesFormValues>({
  control,
  index,
}: Readonly<{ control: Control<T>; index: number }>) {
  const sets =
    (useWatch({
      control,
      name: `exercises.${index}.sets` as FieldPath<T>,
    }) as EditableDraftSet[] | undefined) ?? [];
  const exercise = useWatch({
    control,
    name: `exercises.${index}.exercise` as FieldPath<T>,
  }) as ExerciseSummary;
  return (
    <WorkoutExerciseSummary
      cardio={exercise.activity_type === 'cardio'}
      sets={sets.map((set) => ({ ...set, value: set.weight }))}
    />
  );
}

export function EditableExerciseCard<T extends ExercisesFormValues>({
  control,
  index,
  allowLegacyCardio = false,
  ...card
}: Readonly<
  {
    control: Control<T>;
    index: number;
    allowLegacyCardio?: boolean;
  } & Omit<
    React.ComponentProps<typeof WorkoutExerciseCard>,
    'summary' | 'onAddSet' | 'canAddSet' | 'children'
  >
>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const unit: WeightUnit = 'kg';
  const exercise = useWatch({
    control,
    name: `exercises.${index}.exercise` as FieldPath<T>,
  }) as ExerciseSummary;
  const cardio = exercise.activity_type === 'cardio';
  const { fields, append, remove } = useFieldArray({
    control: control as unknown as Control<ExercisesFormValues>,
    name: `exercises.${index}.sets`,
  });

  return (
    <WorkoutExerciseCard
      {...card}
      summary={<SetSummary control={control} index={index} />}
      onAddSet={() => append(emptyDraftSet(unit))}
      canAddSet={fields.length < 100}
    >
      {fields.map((set, i) => (
        <Controller
          key={set.id}
          control={control as unknown as Control<ExercisesFormValues>}
          name={`exercises.${index}.sets.${i}`}
          rules={{
            validate: (value) =>
              (cardio
                ? Boolean(cardioInput(value)) || (allowLegacyCardio && unchangedLegacyCardio(value))
                : validWeight(value.weight, value.unit, 2) &&
                  /^\d+$/.test(value.reps) &&
                  Number(value.reps) >= 1 &&
                  Number(value.reps) <= 2147483647) ||
              getTranslation(language)('training.enterValidSetValues_af628f'),
          }}
          render={({ field, fieldState }) => (
            <View style={ui.gap}>
              {allowLegacyCardio && cardio && field.value.legacy ? (
                <Text style={{ color: p['ink-muted'] }}>
                  {es
                    ? `Plan anterior: ${field.value.weight || '—'} kg · ${field.value.reps || '—'} rep. Introduce la distancia y el tiempo para sustituirlo.`
                    : `Previous default: ${field.value.weight || '—'} kg · ${field.value.reps || '—'} reps. Enter distance and time to replace it.`}
                </Text>
              ) : null}
              <SetFields
                cardio={cardio}
                set={{
                  ...field.value,
                  id: set.id,
                  value: field.value.weight,
                  unit: field.value.unit,
                  reps: field.value.reps,
                }}
                unit={unit}
                decimals={2}
                number={i + 1}
                label={
                  es
                    ? `Ejercicio ${index + 1}, serie ${i + 1}`
                    : `Exercise ${index + 1} set ${i + 1}`
                }
                disabled={card.disabled}
                onChange={(next) =>
                  field.onChange({
                    legacy: field.value.legacy,
                    legacyCardio: field.value.legacyCardio,
                    distance: next.distance,
                    hours: next.hours,
                    minutes: next.minutes,
                    seconds: next.seconds,
                    weight: next.value,
                    unit: next.unit,
                    reps: next.reps,
                    ...(next.value === field.value.weight && next.unit === field.value.unit
                      ? { canonicalWeight: field.value.canonicalWeight }
                      : {}),
                  })
                }
                onRemove={() => remove(i)}
              />
              {fieldState.error ? (
                <Text accessibilityRole="alert" style={{ color: p.danger }}>
                  {fieldState.error.message}
                </Text>
              ) : null}
            </View>
          )}
        />
      ))}
    </WorkoutExerciseCard>
  );
}

export function useDiscardBackHandler({
  alive,
  pending,
  isDirty,
  onPromptDiscard,
  onClose,
}: Readonly<{
  alive: React.RefObject<boolean>;
  pending: boolean;
  isDirty: boolean;
  onPromptDiscard: () => void;
  onClose: () => void;
}>) {
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!alive.current) return false;
      if (pending) return true;
      if (isDirty) onPromptDiscard();
      else onClose();
      return true;
    });
    return () => listener.remove();
  }, [alive, pending, isDirty, onPromptDiscard, onClose]);
}

export function DiscardEditsModal({
  visible,
  testID,
  onKeepEditing,
  onDiscard,
}: Readonly<{
  visible: boolean;
  testID: string;
  onKeepEditing: () => void;
  onDiscard: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeepEditing}>
      <View
        testID={testID}
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: spacing['space-6'],
          backgroundColor: p.scrim,
        }}
      >
        <View
          accessibilityViewIsModal
          style={[
            ui.card,
            styles.modalCard,
            { backgroundColor: p['surface-200'], borderWidth: 1, borderColor: p.line },
          ]}
        >
          <Text accessibilityRole="alert" style={[ui.heading, { color: p.ink }]}>
            {t('training.discardYourUnsavedChanges_ec01af')}
          </Text>
          <Text style={{ color: p['ink-muted'] }}>
            {t('training.yourChangesHaveNotBeenSaved_5fa8fc')}
          </Text>
          <AppAction
            variant="neutral"
            label={t('training.keepEditing_ba7ea4')}
            onPress={onKeepEditing}
          />
          <AppAction variant="danger" label={t('training.discard_671592')} onPress={onDiscard} />
        </View>
      </View>
    </Modal>
  );
}

export function EditableTitleField<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  emptyMessage,
  disabled,
}: Readonly<{
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  placeholder: string;
  emptyMessage: string;
  disabled: boolean;
}>) {
  const p = usePalette();
  const language = useLanguage();
  return (
    <Controller
      control={control}
      name={name}
      rules={{
        validate: (value: string) => value.trim().length > 0 || emptyMessage,
        maxLength: {
          value: 150,
          message: getTranslation(language)('training.useAtMost150Characters_12750f'),
        },
      }}
      render={({ field, fieldState }) => (
        <>
          <TextField
            accessibilityLabel={label}
            placeholder={placeholder}
            maxLength={150}
            inputStyle={textStyles['title-lg']}
            containerStyle={{
              backgroundColor: p['surface-100'],
              borderWidth: 0,
              borderBottomWidth: 1,
              borderRadius: 0,
              paddingHorizontal: 0,
            }}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            editable={!disabled}
          />
          {fieldState.error ? (
            <Text accessibilityRole="alert" style={{ color: p.danger }}>
              {fieldState.error.message}
            </Text>
          ) : null}
        </>
      )}
    />
  );
}

export function EditableExercisesList<T extends ExercisesFormValues>({
  testID,
  control,
  fields,
  editingSlot,
  setEditingSlot,
  setDetailId,
  setPicker,
  setDragging,
  move,
  remove,
  pending,
  disabled,
  allowLegacyCardio = false,
  header,
  footerExtra,
  rootError,
  saveError,
  contentStyle,
}: Readonly<{
  testID: string;
  control: Control<T>;
  fields: (EditableDraftExercise & { id: string })[];
  editingSlot: string | null;
  setEditingSlot: (id: string | null) => void;
  setDetailId: (id: number | null) => void;
  setPicker: (open: boolean) => void;
  setDragging: (dragging: boolean) => void;
  move: (from: number, to: number) => void;
  remove: (index: number) => void;
  pending: boolean;
  disabled: boolean;
  allowLegacyCardio?: boolean;
  header: React.ReactElement;
  footerExtra?: React.ReactNode;
  rootError?: string;
  saveError?: Error | null;
  contentStyle?: ViewStyle;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  return (
    <DraggableFlatList
      testID={testID}
      data={fields}
      keyExtractor={(slot) => slot.id}
      containerStyle={ui.screen}
      contentContainerStyle={contentStyle ? [ui.content, contentStyle] : ui.content}
      keyboardShouldPersistTaps="handled"
      activationDistance={8}
      onDragBegin={() => {
        Keyboard.dismiss();
        setDragging(true);
      }}
      onDragEnd={({ from, to }) => {
        if (from !== to) move(from, to);
        setDragging(false);
      }}
      ListHeaderComponent={header}
      renderItem={({ item: slot, getIndex, drag, isActive }) => {
        const index = getIndex();
        if (index === undefined) return null;
        return (
          <EditableExerciseCard
            control={control}
            index={index}
            allowLegacyCardio={allowLegacyCardio}
            exercise={slot.exercise}
            active={isActive}
            dragId={pending ? undefined : `reorder-card-${slot.id}`}
            onDrag={pending ? undefined : drag}
            onMove={(delta) => {
              if (disabled) return;
              const target = index + delta;
              if (target >= 0 && target < fields.length) move(index, target);
            }}
            onRemove={() => {
              remove(index);
              if (editingSlot === slot.id) setEditingSlot(null);
            }}
            addSetLabel={
              es ? `Añadir serie al ejercicio ${index + 1}` : `Add set to exercise ${index + 1}`
            }
            disabled={disabled}
            onSets={() => setEditingSlot(editingSlot === slot.id ? null : slot.id)}
            expanded={editingSlot === slot.id}
            onDetails={() => setDetailId(slot.exercise.id)}
          />
        );
      }}
      ListFooterComponent={
        <View style={ui.gap}>
          <AppAction
            variant="positive"
            icon="add"
            label={getTranslation(language)('training.addExercise_89dbcf')}
            onPress={() => setPicker(true)}
            disabled={disabled || fields.length >= 500}
          />
          {rootError ? (
            <Text accessibilityRole="alert" style={{ color: p.danger }}>
              {rootError}
            </Text>
          ) : null}
          {saveError ? (
            <View style={ui.gap}>
              <Failure error={saveError} />
            </View>
          ) : null}
          {footerExtra}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  modalCard: { width: '100%', maxWidth: 420 },
});
