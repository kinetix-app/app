import { getTranslation } from '@/i18n/catalog';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '@/i18n/Language';
import { Platform, Pressable, Text, View, type PressableProps } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { formatCardioTime, type CardioValues } from '../cardio';
import type { ExerciseSummary } from '../schemas';
import { ExerciseImage } from './ExerciseImage';
import { IconButton, ui } from './ui';
import { SetColumnHeaders } from './SetFields';
import { displayWeight, type ActualSet } from '../sessionDraft';

export function WorkoutTimer({
  startedAt,
  endedAt,
  compact = false,
  onOverlay = false,
}: Readonly<{
  startedAt: string;
  endedAt?: string;
  compact?: boolean;
  onOverlay?: boolean;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const foreground = onOverlay ? p['overlay-ink'] : p['brand-ink'];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(
    0,
    Math.floor(((endedAt ? Date.parse(endedAt) : now) - Date.parse(startedAt)) / 1000),
  );
  const hours = Math.floor(seconds / 3600);
  const time = formatElapsedTime(hours, seconds);
  return (
    <View style={ui.row}>
      <Feather name="clock" size={18} color={foreground} />
      <Text
        accessibilityLabel={getTranslation(language)('dynamicMessages.workoutDuration_6549ff', {
          value1: time,
        })}
        style={[
          compact ? textStyles.label : textStyles['title-md'],
          { color: foreground, fontVariant: ['tabular-nums'] },
        ]}
      >
        {time}
      </Text>
    </View>
  );
}

function formatElapsedTime(hours: number, seconds: number) {
  const hourPrefix = hours > 0 ? `${hours}:` : '';
  const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  return `${hourPrefix}${minutes}:${remainder}`;
}

/** Shared header summary for planned values and actual session input. */
export function WorkoutExerciseSummary({
  sets,
  savedCount,
  cardio = false,
}: Readonly<{
  sets: readonly (Pick<ActualSet, 'value' | 'unit' | 'reps'> & CardioValues)[];
  savedCount?: number;
  cardio?: boolean;
}>) {
  const p = usePalette();
  const language = useLanguage();
  function range(key: 'reps' | 'value') {
    const values = sets
      .map((set) => {
        const value = key === 'value' ? displayWeight(set.value, set.unit, 'kg') : set.reps;
        return value.trim() ? Number(value) : Number.NaN;
      })
      .filter(Number.isFinite);
    if (!values.length) return '—';
    const low = Math.min(...values);
    const high = Math.max(...values);
    return low === high ? String(low) : `${low}–${high}`;
  }
  const setLabel = sets.length === 1 ? 'set' : 'sets';
  return (
    <View style={{ gap: spacing['space-2'] }}>
      <Text style={[textStyles.label, { color: p['brand-ink'], fontVariant: ['tabular-nums'] }]}>
        {savedCount === undefined
          ? `${sets.length} ${setLabel}`
          : getTranslation(language)('dynamicMessages.setsSaved_d4a1f9', {
              value1: savedCount,
              value2: sets.length,
            })}
      </Text>
      <Text
        style={[textStyles['body-sm'], { color: p['ink-muted'], fontVariant: ['tabular-nums'] }]}
      >
        {cardio ? cardioSummary(sets) : `${range('reps')} reps · ${range('value')} kg`}
      </Text>
    </View>
  );
}

function cardioSummary(sets: readonly CardioValues[]) {
  const distances = sets.flatMap(({ distance }) =>
    distance && /^\d+(\.\d{1,2})?$/.test(distance) && Number(distance) <= 999999.99
      ? [Number(distance)]
      : [],
  );
  const durations = sets.flatMap(({ hours, minutes, seconds }) => {
    if (![hours, minutes, seconds].every((value) => value !== undefined && /^\d+$/.test(value)))
      return [];
    const duration = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
    return Number(minutes) <= 59 && Number(seconds) <= 59 && duration <= 2147483647
      ? [duration]
      : [];
  });
  return `${summaryRange(distances, String)} km · ${summaryRange(durations, (duration) =>
    formatCardioTime(
      String(Math.floor(duration / 3600)),
      String(Math.floor((duration % 3600) / 60)),
      String(duration % 60),
    ),
  )}`;
}

function summaryRange(values: number[], format: (value: number) => string) {
  if (!values.length) return '—';
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? format(low) : `${format(low)}–${format(high)}`;
}

/** Shared inline exercise editor. Name toggles sets; image opens catalogue information. */
export function WorkoutExerciseCard({
  exercise,
  summary,
  onSets,
  onDetails,
  disabled,
  active,
  expanded = false,
  onRemove,
  onAddSet,
  addSetLabel,
  canAddSet = true,
  confirmSets = false,
  children,
  dragId,
  onDrag,
  onMove,
}: React.PropsWithChildren<{
  exercise: ExerciseSummary;
  summary: React.ReactNode;
  onSets: () => void;
  onDetails: () => void;
  disabled: boolean;
  active?: boolean;
  expanded?: boolean;
  onRemove: () => void;
  onAddSet: () => void;
  addSetLabel: string;
  canAddSet?: boolean;
  confirmSets?: boolean;
  dragId?: string;
  onDrag?: () => void;
  onMove?: (delta: number) => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const [actions, setActions] = useState(false);
  return (
    <>
      <Pressable
        aria-hidden={actions}
        accessibilityElementsHidden={actions}
        importantForAccessibility={actions ? 'no-hide-descendants' : 'auto'}
        {...exerciseReorderKeys(onMove, disabled)}
        nativeID={dragId}
        accessible={false}
        accessibilityLabel={
          dragId
            ? getTranslation(language)('dynamicMessages.reorder_b6370c', {
                value1: exercise.name,
              })
            : undefined
        }
        accessibilityHint={
          dragId
            ? getTranslation(language)('training.holdAndDragToReorderUseArrow_80e0a3')
            : undefined
        }
        disabled={disabled}
        onLongPress={onDrag}
        delayLongPress={250}
        style={[
          ui.card,
          {
            backgroundColor: active ? p['surface-300'] : p['surface-200'],
            borderWidth: 1,
            borderColor: active ? p.brand : p.line,
          },
        ]}
      >
        <View style={[ui.row, { alignItems: 'flex-start' }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={getTranslation(language)('dynamicMessages.detailsFor_43fa13', {
              value1: exercise.name,
            })}
            nativeID={dragId ? `${dragId}-drag-details` : undefined}
            onPress={onDetails}
            onLongPress={onDrag}
            delayLongPress={250}
            disabled={disabled}
            style={{
              width: '32%',
              minHeight: 100,
              borderRadius: radii['radius-md'],
              backgroundColor: p['surface-300'],
              overflow: 'hidden',
            }}
          >
            <ExerciseImage
              imageUrl={exercise.image_url}
              accessibilityLabel={exercise.name}
              resizeMode="contain"
              style={{ width: '100%', height: 100 }}
              fallback={
                <View
                  style={{ minHeight: 100, justifyContent: 'center', padding: spacing['space-3'] }}
                >
                  <Text style={{ color: p['ink-muted'] }}>
                    {getTranslation(language)('training.noImage_127894')}
                  </Text>
                </View>
              }
            />
          </Pressable>
          <View style={{ flex: 1, gap: spacing['space-2'] }}>
            <View style={[ui.row, { alignItems: 'flex-start', gap: spacing['space-1'] }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={getTranslation(language)('dynamicMessages.editSetsFor_d7f038', {
                  value1: exercise.name,
                })}
                nativeID={dragId ? `${dragId}-drag-title` : undefined}
                accessibilityHint={
                  dragId
                    ? getTranslation(language)('training.holdAndDragToReorder_e73459')
                    : undefined
                }
                accessibilityActions={
                  onMove
                    ? [
                        {
                          name: 'increment',
                          label: getTranslation(language)('training.moveExerciseLater_cd3821'),
                        },
                        {
                          name: 'decrement',
                          label: getTranslation(language)('training.moveExerciseEarlier_7f74db'),
                        },
                      ]
                    : undefined
                }
                onAccessibilityAction={({ nativeEvent }) => {
                  if (!disabled) onMove?.(nativeEvent.actionName === 'increment' ? 1 : -1);
                }}

                aria-expanded={expanded}
                accessibilityState={{ expanded, disabled }}
                onPress={onSets}
                onLongPress={onDrag}
                delayLongPress={250}
                disabled={disabled}
                style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
              >
                <Text style={[textStyles.label, { color: p.ink }]}>{exercise.name}</Text>
              </Pressable>
              <IconButton
                icon="more-horizontal"
                label={getTranslation(language)('dynamicMessages.actionsFor_0dece7', {
                  value1: exercise.name,
                })}
                disabled={disabled}
                onPress={() => setActions(true)}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              aria-expanded={expanded}
              accessibilityState={{ expanded, disabled }}
              disabled={disabled}
              onPress={onSets}
              onLongPress={onDrag}
              delayLongPress={250}
              style={({ pressed }) => ({
                minHeight: sizes['tap-min'],
                justifyContent: 'center',
                opacity: pressed && !disabled ? 0.7 : 1,
              })}
            >
              {summary}
            </Pressable>
          </View>
        </View>
        {expanded ? (
          <View style={ui.gap}>
            {exercise.activity_type !== 'cardio' ? (
              <SetColumnHeaders confirmation={confirmSets} />
            ) : null}
            {children}
            <AppAction
              variant="positive"
              icon="add"
              label={getTranslation(language)('training.addSet_11e7f7')}
              accessibilityLabel={addSetLabel}
              onPress={onAddSet}
              disabled={disabled || !canAddSet}
            />
          </View>
        ) : null}
      </Pressable>
      {actions ? (
        <AppDialog
          title={getTranslation(language)('training.exerciseActions_0fee7f')}
          onClose={() => setActions(false)}
        >
          <View style={ui.gap}>
            <AppAction
              variant="danger"
              icon="trash-outline"
              label={getTranslation(language)('training.removeExercise_6427a5')}
              disabled={disabled}
              onPress={() => {
                setActions(false);
                onRemove();
              }}
            />
            <AppAction
              variant="neutral"
              icon="close-outline"
              label={getTranslation(language)('training.cancel_a25d0b')}
              onPress={() => setActions(false)}
            />
          </View>
        </AppDialog>
      ) : null}
    </>
  );
}

function exerciseReorderKeys(onMove: ((delta: number) => void) | undefined, disabled: boolean) {
  if (Platform.OS !== 'web' || !onMove) return {};
  return {
    onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      if (disabled || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (
        target !== event.currentTarget &&
        target.closest('input, button, [role="button"], a') &&
        !target.closest('[id$="-drag-title"]')
      )
        return;
      event.preventDefault();
      onMove(event.key === 'ArrowUp' ? -1 : 1);
    },
    // React Native Web passes a DOM keyboard event; native's public type omits DOM fields.
  } as unknown as Pick<PressableProps, 'onKeyDown'>;
}
