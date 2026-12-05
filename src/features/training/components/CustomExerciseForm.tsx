import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation } from '@tanstack/react-query';
import type * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { IconButton } from '@/components/IconButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TextField } from '@/components/TextField';
import { getMaxImageUploadMb } from '@/config/environment';
import { useSingleImagePicker } from '@/hooks/useSingleImagePicker';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage, type Language } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { trainingApi } from '../api';
import { catalogueLabel } from '../catalogueLabels';
import { customExerciseInputSchema, type CustomExerciseActivity, type Exercise } from '../schemas';
import { ExerciseImage } from './ExerciseImage';
import { customExerciseForm, pickExercisePicture } from './exercisePicture';
import { ui } from './ui';

type PictureDraft = ImagePicker.ImagePickerAsset | null | undefined;

function initialActivity(exercise?: Exercise): CustomExerciseActivity {
  return exercise?.activity_type === 'cardio' ? 'cardio' : 'gym';
}

function submitErrorMessage(error: unknown, language: Language) {
  const t = getTranslation(language);
  if (error instanceof ApiError) {
    if (error.status === 409) return t('training.exerciseActivityTypeInUse');
    if (error.status === 413)
      return t('training.exercisePhotoTooLarge', { maxMb: getMaxImageUploadMb() });
    if (error.status === 415) return t('training.exercisePhotoUnsupported');
  }
  return t('training.couldNotSaveExercise');
}

export function CustomExerciseForm({
  accountId,
  exercise,
  initialName = '',
  bodyPartOptions,
  backLabel,
  onSaved,
  onCancel,
}: Readonly<{
  accountId: number;
  exercise?: Exercise;
  initialName?: string;
  bodyPartOptions: readonly string[];
  backLabel: string;
  onSaved: (exercise: Exercise) => void;
  onCancel: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const editing = Boolean(exercise);

  const [name, setName] = useState(exercise?.name ?? initialName);
  const [overview, setOverview] = useState(exercise?.overview ?? '');
  const [activityType, setActivityType] = useState<CustomExerciseActivity>(() =>
    initialActivity(exercise),
  );
  const [bodyParts, setBodyParts] = useState<string[]>(exercise?.body_parts ?? []);
  const [picture, setPicture] = useState<PictureDraft>();
  const [pictureBusy, setPictureBusy] = useState(false);
  const [nameError, setNameError] = useState('');

  const availableBodyParts = useMemo(
    () =>
      [...new Set([...bodyParts, ...bodyPartOptions])].sort((a, b) =>
        catalogueLabel(a, language).localeCompare(catalogueLabel(b, language), language),
      ),
    [bodyParts, bodyPartOptions, language],
  );

  const save = useMutation({
    mutationFn: async () => {
      const parsed = customExerciseInputSchema.parse({
        name,
        overview: overview.trim() || null,
        activity_type: activityType,
        body_parts: bodyParts,
      });
      if (exercise) {
        const form = customExerciseForm(
          {
            ...parsed,
            remove_picture: picture === null,
          },
          picture ?? undefined,
        );
        return trainingApi.updateExercise(exercise.id, form);
      }
      const form = customExerciseForm(parsed, picture ?? undefined);
      return trainingApi.createExercise(form);
    },
    retry: false,
    onSuccess: onSaved,
  });

  const busy = save.isPending || pictureBusy;

  function submit() {
    if (busy) return;
    if (!name.trim()) {
      setNameError(t('training.enterExerciseName'));
      return;
    }
    setNameError('');
    save.reset();
    save.mutate();
  }

  function toggleBodyPart(part: string) {
    setBodyParts((previous) =>
      previous.includes(part) ? previous.filter((value) => value !== part) : [...previous, part],
    );
  }

  let submitLabel = t('training.createExerciseSubmit');
  if (editing) {
    submitLabel = save.isPending ? t('training.savingChanges') : t('training.saveChanges');
  } else if (save.isPending) {
    submitLabel = t('training.creatingExercise');
  }

  return (
    <ScrollView
      testID="custom-exercise-form"
      style={ui.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={ui.content}
    >
      <View style={{ gap: spacing['space-2'] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCancel}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: 'flex-start',
            minHeight: sizes['tap-min'],
            gap: spacing['space-1'],
            opacity: pressed || busy ? 0.55 : 1,
          })}
        >
          <Ionicons name="chevron-back" size={18} color={p['ink-muted']} />
          <Text style={[textStyles.label, { color: p['ink-muted'] }]}>{backLabel}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[textStyles['title-lg'], { color: p.ink }]}>
          {editing ? t('training.editCustomExercise') : t('training.newCustomExercise')}
        </Text>
      </View>

      <SurfaceCard>
        <ExercisePictureField
          accountId={accountId}
          name={name}
          activityType={activityType}
          existingImageUrl={exercise?.image_url ?? null}
          draft={picture}
          disabled={busy}
          onChange={setPicture}
          onBusy={setPictureBusy}
        />

        <View style={{ gap: spacing['space-2'] }}>
          <Text style={[textStyles.label, { color: p.ink }]}>
            {t('training.exerciseNameLabel')}
          </Text>
          <TextField
            accessibilityLabel={t('training.exerciseNameLabel')}
            placeholder={t('training.exerciseNamePlaceholder')}
            maxLength={150}
            value={name}
            editable={!busy}
            invalid={Boolean(nameError)}
            onChangeText={(value) => {
              setName(value);
              if (nameError && value.trim()) setNameError('');
            }}
          />
          {nameError ? (
            <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
              {nameError}
            </Text>
          ) : null}
        </View>

        <View style={{ gap: spacing['space-2'] }}>
          <Text style={[textStyles.label, { color: p.ink }]}>
            {t('training.exerciseTypeLabel')}
          </Text>
          <SegmentedControl
            accessibilityLabel={t('training.exerciseTypeLabel')}
            value={activityType}
            disabled={busy}
            onChange={setActivityType}
            options={[
              {
                value: 'gym',
                label: t('training.exerciseTypeGym'),
                icon: 'barbell-outline',
              },
              {
                value: 'cardio',
                label: t('training.exerciseTypeCardio'),
                icon: 'walk-outline',
              },
            ]}
          />
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {activityType === 'cardio'
              ? t('training.exerciseTypeCardioHint')
              : t('training.exerciseTypeGymHint')}
          </Text>
        </View>

        {availableBodyParts.length > 0 ? (
          <BodyPartChipSelector
            options={availableBodyParts}
            selected={bodyParts}
            disabled={busy}
            onToggle={toggleBodyPart}
            onClear={() => setBodyParts([])}
          />
        ) : null}

        <View style={{ gap: spacing['space-2'] }}>
          <Text style={[textStyles.label, { color: p.ink }]}>
            {t('training.exerciseDescriptionLabel')}
          </Text>
          <TextField
            accessibilityLabel={t('training.exerciseDescriptionLabel')}
            placeholder={t('training.exerciseDescriptionPlaceholder')}
            value={overview}
            editable={!busy}
            multiline
            maxLength={1000}
            inputStyle={{ minHeight: 84, textAlignVertical: 'top' }}
            onChangeText={setOverview}
          />
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'], textAlign: 'right' }]}>
            {overview.length}/1000
          </Text>
        </View>

        {save.isError ? (
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {submitErrorMessage(save.error, language)}
          </Text>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: spacing['space-3'],
          }}
        >
          <AppAction
            compact
            label={t('training.cancel_a25d0b')}
            disabled={busy}
            onPress={onCancel}
          />
          <AppAction
            compact
            variant="primary"
            icon={editing ? 'checkmark' : 'add'}
            label={submitLabel}
            disabled={busy}
            onPress={submit}
          />
        </View>
      </SurfaceCard>
    </ScrollView>
  );
}

function ExercisePictureField({
  accountId,
  name,
  activityType,
  existingImageUrl,
  draft,
  disabled,
  onChange,
  onBusy,
}: Readonly<{
  accountId: number;
  name: string;
  activityType: CustomExerciseActivity;
  existingImageUrl: string | null;
  draft: PictureDraft;
  disabled: boolean;
  onChange: (next: PictureDraft) => void;
  onBusy: (busy: boolean) => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const visiblePath = draft === null ? null : existingImageUrl;
  const hasPicture = Boolean(draft || visiblePath);
  const { pending, error, choose, clearError } = useSingleImagePicker({
    disabled,
    onBusy,
    onSelect: onChange,
    pick: () => pickExercisePicture(language),
    fallbackError: t('training.exercisePhotoFailed'),
  });
  return (
    <View style={{ gap: spacing['space-2'] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radii['radius-md'],
            overflow: 'hidden',
            backgroundColor: p['brand-soft'],
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ExerciseImage
            accountId={accountId}
            imageUrl={visiblePath}
            preview={draft?.uri}
            accessibilityLabel={name || t('training.exercisePictureLabel')}
            resizeMode="cover"
            style={{ width: 64, height: 64 }}
            fallback={
              <Ionicons
                name={activityType === 'cardio' ? 'walk-outline' : 'barbell-outline'}
                size={28}
                color={p['brand-ink']}
              />
            }
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[textStyles.label, { color: p.ink }]}>
            {t('training.exercisePictureLabel')}
          </Text>
          {pending ? (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('training.openingPhotos')}
            </Text>
          ) : null}
        </View>
        {hasPicture ? (
          <IconButton
            label={t('training.removeExercisePicture')}
            icon="trash-outline"
            disabled={pending || disabled}
            onPress={() => {
              clearError();
              onChange(null);
            }}
          />
        ) : null}
        <IconButton
          label={
            hasPicture ? t('training.replaceExercisePicture') : t('training.chooseExercisePicture')
          }
          icon="image-outline"
          disabled={pending || disabled}
          onPress={() => {
            void choose();
          }}
        />
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function BodyPartChipSelector({
  options,
  selected,
  disabled,
  onToggle,
  onClear,
}: Readonly<{
  options: readonly string[];
  selected: readonly string[];
  disabled: boolean;
  onToggle: (part: string) => void;
  onClear: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  return (
    <View style={{ gap: spacing['space-2'] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[textStyles.label, { color: p.ink }]}>
          {t('training.exerciseBodyPartsLabel')}
        </Text>
        {selected.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('training.clear_fb96ea')}
            disabled={disabled}
            onPress={onClear}
            style={({ pressed }) => ({
              minHeight: sizes['tap-min'],
              justifyContent: 'center',
              paddingHorizontal: spacing['space-2'],
              opacity: disabled || pressed ? 0.55 : 1,
            })}
          >
            <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
              {t('training.clear_fb96ea')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing['space-2'] }}>
        {options.map((part) => {
          const active = selected.includes(part);
          const label = catalogueLabel(part, language);
          const display = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
          return (
            <Pressable
              key={part}
              accessibilityRole="checkbox"
              accessibilityLabel={display}
              accessibilityState={{ checked: active, disabled }}
              aria-checked={active}
              disabled={disabled}
              onPress={() => onToggle(part)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing['space-1'],
                minHeight: sizes['tap-min'],
                paddingHorizontal: spacing['space-3'],
                paddingVertical: spacing['space-2'],
                borderRadius: radii['radius-pill'],
                borderWidth: 1,
                borderColor: active ? p.brand : p['line-strong'],
                backgroundColor: active ? p['brand-soft'] : p['surface-300'],
                opacity: disabled || pressed ? 0.55 : 1,
              })}
            >
              {active ? <Ionicons name="checkmark" size={16} color={p['brand-ink']} /> : null}
              <Text
                style={[
                  textStyles['body-sm'],
                  { color: active ? p['brand-ink'] : p.ink, fontWeight: active ? '600' : '400' },
                ]}
              >
                {display}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
