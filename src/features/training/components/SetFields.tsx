import { getTranslation } from '@/i18n/catalog';
import React, { useState } from 'react';
import { useLanguage } from '@/i18n/Language';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { TextField } from '@/components/TextField';
import { radii, spacing, sizes, textStyles, usePalette } from '@/theme/tokens';
import { formatCardioTime } from '../cardio';
import { setPlaceholders } from '../sessionPresentation';
import type { ActualSet } from '../sessionDraft';
import { displayWeight } from '../sessionDraft';
import { validWeight, type WeightUnit } from '../schemas';
import { ui } from './ui';

export function SetFields({
  set,
  unit,
  label,
  disabled,
  onChange,
  onRemove,
  decimals = 6,
  number,
  onConfirm,
  saved = false,
  guidance,
  cardio = false,
}: Readonly<{
  cardio?: boolean;
  set: ActualSet;
  unit: WeightUnit;
  label: string;
  disabled: boolean;
  decimals?: number;
  number?: number;
  onConfirm?: () => void;
  saved?: boolean;
  guidance?: {
    reps: number | null;
    weightKg: string | null;
    durationSeconds?: number | null;
    distanceKm?: string | null;
  };
  onChange: (set: ActualSet) => void;
  onRemove: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const weightValid = isValidWeight(set, decimals);
  const validReps = isValidReps(set.reps);
  return (
    <View style={ui.gap}>
      <View
        style={[
          ui.row,
          {
            padding: spacing['space-3'],
            borderRadius: radii['radius-md'],
            backgroundColor: saved ? p['brand-soft'] : p['surface-200'],
            borderWidth: saved ? 0 : 1,
            borderColor: p.line,
          },
        ]}
      >
        <SetPosition number={number} label={label} disabled={disabled} onRemove={onRemove} />
        {cardio ? (
          <CardioInputs
            set={set}
            label={label}
            disabled={disabled}
            onChange={onChange}
            guidance={guidance}
          />
        ) : (
          <>
            <View style={{ flex: 1 }}>
              <TextField
                accessibilityLabel={`${label} ${unit}`}
                keyboardType="decimal-pad"
                editable={!disabled}
                value={displayWeight(set.value, set.unit, unit)}
                maxLength={20}
                placeholder={setPlaceholders(guidance, false, unit).first}
                inputStyle={{ textAlign: 'center', fontVariant: ['tabular-nums'] }}
                onChangeText={(value) => onChange({ ...set, value, unit })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                accessibilityLabel={getTranslation(language)('dynamicMessages.reps_072a21', {
                  value1: label,
                })}
                keyboardType="number-pad"
                editable={!disabled}
                value={set.reps}
                maxLength={10}
                placeholder={setPlaceholders(guidance, false, unit).second}
                inputStyle={{ textAlign: 'center', fontVariant: ['tabular-nums'] }}
                onChangeText={(reps) => onChange({ ...set, reps })}
              />
            </View>
          </>
        )}
        <SetAction onConfirm={onConfirm} disabled={disabled} saved={saved} label={label} />
      </View>
      {cardio ? <CardioGuidance set={set} guidance={guidance} /> : null}
      {!cardio && !weightValid ? (
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {getTranslation(language)('dynamicMessages.enterPositiveWeightUpTo999999_5cd598', {
            value1: decimals,
          })}
        </Text>
      ) : null}
      {!cardio && !validReps ? (
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {getTranslation(language)('training.enterPositiveWholeRepetitions_7fdb51')}
        </Text>
      ) : null}
    </View>
  );
}

type CardioFieldProps = Readonly<{
  guidance?: { durationSeconds?: number | null; distanceKm?: string | null };
  set: ActualSet;
  label: string;
  disabled: boolean;
  onChange: (set: ActualSet) => void;
}>;
function CardioInputs({ set, label, disabled, onChange, guidance }: CardioFieldProps) {
  const p = usePalette();
  const language = useLanguage();
  const hasTime = [set.hours, set.minutes, set.seconds].some(
    (part) => part !== undefined && part !== '',
  );
  const time = hasTime
    ? formatCardioTime(set.hours || '0', set.minutes || '0', set.seconds || '0')
    : '';
  const invalidTime = Number(set.minutes) > 59 || Number(set.seconds) > 59;
  return (
    <>
      <View style={{ flex: 1 }}>
        <TextField
          accessibilityLabel={getTranslation(language)('dynamicMessages.distance_d009d7', {
            value1: label,
          })}
          keyboardType="decimal-pad"
          editable={!disabled}
          value={set.distance ?? ''}
          placeholder={setPlaceholders(guidance, true).first}
          inputStyle={{ textAlign: 'center', fontVariant: ['tabular-nums'] }}
          onChangeText={(distance) => onChange({ ...set, distance })}
        />
      </View>
      <View style={{ flex: 1.5, minWidth: 104 }}>
        <TextField
          accessibilityLabel={getTranslation(language)('dynamicMessages.time_f77570', {
            value1: label,
          })}
          accessibilityHint={getTranslation(language)(
            'training.enterDigitsForHoursMinutesAndSeconds_e74bb4',
          )}
          keyboardType="number-pad"
          editable={!disabled}
          value={time}
          placeholder={setPlaceholders(guidance, true).second}
          containerStyle={{ paddingHorizontal: spacing['space-2'] }}
          inputStyle={{
            ...textStyles['body-sm'],
            textAlign: 'center',
            fontVariant: ['tabular-nums'],
          }}
          invalid={invalidTime}
          onChangeText={(value) => {
            const numeric = value.replace(/\D/g, '');
            const digits = numeric.replace(/^0+(?=\d)/, '');
            if (digits.length > 6 || (!value.includes(':') && numeric.length > 6)) return;
            const padded = digits.padStart(6, '0');
            onChange({
              ...set,
              hours: digits ? String(Number(padded.slice(0, -4))) : '',
              minutes: digits ? String(Number(padded.slice(-4, -2))) : '',
              seconds: digits ? String(Number(padded.slice(-2))) : '',
            });
          }}
        />
        {invalidTime ? (
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            {getTranslation(language)('training.minutesAndSecondsMustBeBetween00_613237')}
          </Text>
        ) : null}
      </View>
    </>
  );
}
function CardioGuidance({
  set,
  guidance,
}: Readonly<{
  set: ActualSet;
  guidance?: {
    reps: number | null;
    weightKg: string | null;
    durationSeconds?: number | null;
    distanceKm?: string | null;
  };
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  let previous = null;
  if (guidance && (guidance.reps !== null || guidance.weightKg !== null))
    previous = es
      ? `Resultado anterior: ${guidance.weightKg ?? '—'} kg · ${guidance.reps ?? '—'} rep.`
      : `Previous result: ${guidance.weightKg ?? '—'} kg · ${guidance.reps ?? '—'} reps`;

  return (
    <>
      {set.reps || set.value ? (
        <Text style={{ color: p['ink-muted'] }}>
          {es
            ? `Registro anterior: ${set.value || '—'} ${set.unit} · ${set.reps || '—'} rep. Introduce la distancia y el tiempo para sustituirlo.`
            : `Previous entry: ${set.value || '—'} ${set.unit} · ${set.reps || '—'} reps. Enter distance and time to replace it.`}
        </Text>
      ) : null}
      {previous ? <Text style={{ color: p['ink-muted'] }}>{previous}</Text> : null}
    </>
  );
}

function isValidWeight(set: ActualSet, decimals: number) {
  return !set.value || validWeight(set.value, set.unit, decimals);
}

function isValidReps(reps: string) {
  return !reps || (/^\d+$/.test(reps) && Number(reps) >= 1 && Number(reps) <= 2147483647);
}

function SetPosition({
  number,
  label,
  disabled,
  onRemove,
}: Readonly<{
  number?: number;
  label: string;
  disabled: boolean;
  onRemove: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const [open, setOpen] = useState(false);
  if (!number) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          es ? `Acciones para ${label.toLowerCase()}` : `Actions for ${label.toLowerCase()}`
        }
        accessibilityHint={getTranslation(language)('training.openSetActions_03e8df')}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          width: 44,
          minHeight: 44,
          borderRadius: radii['radius-sm'],
          backgroundColor: p['surface-300'],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={[textStyles.label, { color: p.ink, fontVariant: ['tabular-nums'] }]}>
          {number}
        </Text>
      </Pressable>
      {open ? (
        <AppDialog
          title={getTranslation(language)('dynamicMessages.set_1c9335', { value1: number })}
          onClose={() => setOpen(false)}
        >
          <View style={ui.gap}>
            <AppAction
              variant="danger"
              icon="trash-outline"
              label={getTranslation(language)('training.removeSet_00ca32')}
              onPress={() => {
                setOpen(false);
                onRemove();
              }}
            />
            <AppAction
              variant="neutral"
              icon="close-outline"
              label={getTranslation(language)('training.cancel_a25d0b')}
              onPress={() => setOpen(false)}
            />
          </View>
        </AppDialog>
      ) : null}
    </>
  );
}

export function SetColumnHeaders({ confirmation = false }: Readonly<{ confirmation?: boolean }>) {
  const p = usePalette();
  const language = useLanguage();
  return (
    <View style={[ui.row, { paddingHorizontal: spacing['space-3'] }]}>
      <Text style={{ width: 44, textAlign: 'center', color: p['ink-muted'] }}>
        {getTranslation(language)('training.set_367fa4')}
      </Text>
      <Text style={{ flex: 1, textAlign: 'center', color: p['ink-muted'] }}>kg</Text>
      <Text style={{ flex: 1, textAlign: 'center', color: p['ink-muted'] }}>
        {getTranslation(language)('training.reps_523160')}
      </Text>
      {confirmation ? <View style={{ width: sizes['tap-min'] }} /> : null}
    </View>
  );
}

function SetAction({
  onConfirm,
  disabled,
  saved,
  label,
}: Readonly<{
  onConfirm?: () => void;
  disabled: boolean;
  saved: boolean;
  label: string;
}>) {
  const p = usePalette();
  const language = useLanguage();
  if (!onConfirm) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${saved ? getTranslation(language)('training.unsave_842e92') : getTranslation(language)('training.save_5bd05a')} ${label.toLowerCase()}`}
      accessibilityState={{ disabled, selected: saved }}
      disabled={disabled}
      onPress={onConfirm}
      style={{
        width: sizes['tap-min'],
        height: sizes['tap-min'],
        borderRadius: radii['radius-pill'],
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: saved ? p.brand : p['surface-300'],
        borderWidth: 1,
        borderColor: saved ? p.brand : p['line-strong'],
      }}
    >
      <Feather name="check" size={24} color={saved ? p['on-brand'] : p['ink-muted']} />
    </Pressable>
  );
}
