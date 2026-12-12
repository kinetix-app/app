import { getTranslation } from '@/i18n/catalog';
import type { Language } from '@/i18n/Language';
import type { WorkoutNotificationPayload } from '@/services/notifications/workoutNotification';
import { cardioInput, formatCardioDuration, formatCardioTime } from './cardio';
import { validWeight, type WeightUnit } from './schemas';
import { displayWeight, type ActualSet, type SessionDraft } from './sessionDraft';

export type SessionSlot = SessionDraft['exercises'][number];
export type SetGuidance =
  | {
      reps?: number | null;
      weightKg?: string | null;
      durationSeconds?: number | null;
      distanceKm?: string | null;
    }
  | undefined;

export type SetPlaceholders = {
  first: string;
  second: string;
};

/** The same placeholders used by the workout editor, including empty guidance. */
export function setPlaceholders(
  guidance: SetGuidance,
  cardio: boolean,
  unit: WeightUnit = 'kg',
): SetPlaceholders {
  return cardio
    ? {
        first: guidance?.distanceKm ?? 'km',
        second:
          guidance?.durationSeconds != null
            ? formatCardioDuration(guidance.durationSeconds)
            : 'mm:ss',
      }
    : {
        first:
          guidance?.weightKg != null
            ? Number(displayWeight(guidance.weightKg, 'kg', unit)).toFixed(2)
            : unit,
        second: guidance?.reps != null ? String(guidance.reps) : 'reps',
      };
}

export type SetSaveResolution = {
  original: ActualSet;
  target: ActualSet;
  valid: boolean;
};

/** Shared set-save resolution and validation used by both the screen and active notification. */
export function resolveSetForSave(slot: SessionSlot, setIndex: number): SetSaveResolution | null {
  const original = slot.sets[setIndex];
  if (!original) return null;
  const cardio = slot.exercise.activity_type === 'cardio';
  const guidance = slot.guidance[setIndex];
  const useSuggestedWeight =
    !cardio && !original.saved && original.value === '' && guidance?.weightKg != null;
  const useSuggestedReps =
    !cardio && !original.saved && original.reps === '' && guidance?.reps != null;
  const target: ActualSet = original.saved
    ? original
    : {
        ...original,
        value: useSuggestedWeight ? Number(guidance.weightKg).toFixed(2) : original.value,
        unit: useSuggestedWeight ? ('kg' as const) : original.unit,
        reps: useSuggestedReps ? String(guidance.reps) : original.reps,
      };
  const valid = target.saved
    ? true
    : cardio
      ? Boolean(cardioInput(target))
      : validWeight(target.value, target.unit) &&
        /^\d+$/.test(target.reps) &&
        Number(target.reps) >= 1 &&
        Number(target.reps) <= 2147483647;
  return { original, target, valid };
}

/** Follow the editor's circular progression after the current exercise is completed. */
export function nextPendingExercise(draft: SessionDraft, currentId: string): string | null {
  const index = draft.exercises.findIndex((slot) => slot.id === currentId);
  if (index < 0) return null;
  return (
    [...draft.exercises.slice(index + 1), ...draft.exercises.slice(0, index)].find((slot) =>
      slot.sets.some((set) => !set.saved),
    )?.id ?? null
  );
}

/** First exercise in session order that still has an unsaved set. */
export function findFirstPendingSlot(draft: SessionDraft): SessionSlot | null {
  return draft.exercises.find((slot) => slot.sets.some((set) => !set.saved)) ?? null;
}

export type ActiveNotificationView =
  | {
      kind: 'empty';
      startedAtMs: number;
      endedAtMs: number | null;
      sessionName: string;
    }
  | {
      kind: 'exercise_pending';
      startedAtMs: number;
      endedAtMs: number | null;
      sessionName: string;
      slot: SessionSlot;
      setIndex: number;
      totalSets: number;
      set: ActualSet;
      guidance: SetGuidance;
      cardio: boolean;
      unit: WeightUnit;
      placeholders: SetPlaceholders;
      canSave: boolean;
    }
  | {
      kind: 'exercise_completed';
      startedAtMs: number;
      endedAtMs: number | null;
      sessionName: string;
      slot: SessionSlot;
    };

function parseTimestamp(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Pure selector for the active workout notification state.
 * Mirrors OngoingSession: expanded exercise takes precedence; otherwise the first pending slot.
 */
export function resolveActiveNotificationView(
  draft: SessionDraft,
  selectedSlotId: string | null,
  lastCompletedSlotId: string | null,
): ActiveNotificationView {
  const startedAtMs = parseTimestamp(draft.startedAt) ?? Date.now();
  const endedAtMs = parseTimestamp(draft.frozen?.ended_at);

  if (draft.exercises.length === 0) {
    return {
      kind: 'empty',
      startedAtMs,
      endedAtMs,
      sessionName: draft.name,
    };
  }

  const firstPending = findFirstPendingSlot(draft);
  if (!firstPending) {
    const lastCompleted =
      (lastCompletedSlotId
        ? draft.exercises.find((slot) => slot.id === lastCompletedSlotId)
        : undefined) ?? draft.exercises[draft.exercises.length - 1];
    return {
      kind: 'exercise_completed',
      startedAtMs,
      endedAtMs,
      sessionName: draft.name,
      slot: lastCompleted,
    };
  }

  const expandedSlot = selectedSlotId
    ? (draft.exercises.find((slot) => slot.id === selectedSlotId) ?? null)
    : null;
  const slot = expandedSlot ?? firstPending;
  const setIndex = slot.sets.findIndex((set) => !set.saved);
  if (setIndex < 0) {
    return {
      kind: 'exercise_completed',
      startedAtMs,
      endedAtMs,
      sessionName: draft.name,
      slot,
    };
  }

  const cardio = slot.exercise.activity_type === 'cardio';
  const unit: WeightUnit = 'kg';
  const guidance = slot.guidance[setIndex];
  const set = slot.sets[setIndex];
  const placeholders = setPlaceholders(guidance, cardio, unit);
  const resolution = resolveSetForSave(slot, setIndex);

  return {
    kind: 'exercise_pending',
    startedAtMs,
    endedAtMs,
    sessionName: draft.name,
    slot,
    setIndex,
    totalSets: slot.sets.length,
    set,
    guidance,
    cardio,
    unit,
    placeholders,
    canSave: Boolean(!draft.frozen && resolution?.valid),
  };
}

function formatPreviousValuesText(
  view: Extract<ActiveNotificationView, { kind: 'exercise_pending' }>,
  language: Language,
): string {
  const t = getTranslation(language);
  if (view.cardio) {
    const enteredDistance = view.set.distance?.trim();
    const first = enteredDistance
      ? `${enteredDistance} km`
      : view.guidance?.distanceKm != null
        ? `${view.placeholders.first} km`
        : view.placeholders.first;
    const hasEnteredTime = [view.set.hours, view.set.minutes, view.set.seconds].some(
      (part) => part !== undefined && part !== '',
    );
    const second = hasEnteredTime
      ? formatCardioTime(view.set.hours || '0', view.set.minutes || '0', view.set.seconds || '0')
      : view.placeholders.second;
    return t('workoutNotification.previousPair', { first, second });
  }

  const enteredWeight = view.set.value.trim();
  const first = enteredWeight
    ? `${displayWeight(view.set.value, view.set.unit, view.unit)} ${view.unit}`
    : view.guidance?.weightKg != null
      ? `${view.placeholders.first} ${view.unit}`
      : view.placeholders.first;

  const repsUnit = t('workoutNotification.repsUnit');
  const enteredReps = view.set.reps.trim();
  const second = enteredReps
    ? `${enteredReps} ${repsUnit}`
    : view.guidance?.reps != null
      ? `${view.placeholders.second} ${repsUnit}`
      : view.placeholders.second;

  return t('workoutNotification.previousPair', { first, second });
}

export function formatNotificationPayload(
  view: ActiveNotificationView,
  language: Language,
  saving = false,
): WorkoutNotificationPayload {
  const t = getTranslation(language);
  const base = {
    channelName: t('workoutNotification.channelName'),
    channelDescription: t('workoutNotification.channelDescription'),
    sessionName: view.sessionName,
    startedAtMs: view.startedAtMs,
    endedAtMs: view.endedAtMs,
    saving,
  };

  if (view.kind === 'empty') {
    return {
      ...base,
      mode: 'empty',
      exerciseName: null,
      exerciseImageUrl: null,
      setProgressText: null,
      previousValuesText: null,
      statusText: t('workoutNotification.emptyPrompt'),
      slotId: null,
      setId: null,
      canSaveSet: false,
      saveButtonLabel: null,
    };
  }

  if (view.kind === 'exercise_completed') {
    return {
      ...base,
      mode: 'exercise_completed',
      exerciseName: view.slot.exercise.name,
      exerciseImageUrl: view.slot.exercise.image_url,
      setProgressText: null,
      previousValuesText: null,
      statusText: t('workoutNotification.exerciseFinished'),
      slotId: view.slot.id,
      setId: null,
      canSaveSet: false,
      saveButtonLabel: null,
    };
  }

  const canSaveSet = view.canSave && !saving;
  return {
    ...base,
    mode: 'exercise_pending',
    exerciseName: view.slot.exercise.name,
    exerciseImageUrl: view.slot.exercise.image_url,
    setProgressText: t('workoutNotification.setProgress', {
      current: view.setIndex + 1,
      total: view.totalSets,
    }),
    previousValuesText: formatPreviousValuesText(view, language),
    statusText: saving
      ? t('workoutNotification.savingSet')
      : view.canSave
        ? null
        : t('workoutNotification.openAppToEnterValues'),
    slotId: view.slot.id,
    setId: view.set.id,
    canSaveSet,
    saveButtonLabel: canSaveSet ? t('workoutNotification.saveSetAction') : null,
  };
}
