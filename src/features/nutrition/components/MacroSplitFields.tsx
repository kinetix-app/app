import type { Language } from '@/i18n/Language';
import { getTranslation } from '@/i18n/catalog';
import React from 'react';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { selectCopy, useLanguage } from '@/i18n/Language';
import { Badge, type BadgeTone } from '@/components/Badge';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import {
  hundredths,
  macroBudget,
  macroFields,
  percentageTotal,
  convertMacroDraft,
  rebalanceGrams,
  rebalancePercentages,
  type Macro,
  type MacroGoalValues,
  type MacroMode,
} from '../macroSplit';
import { MacroRange } from './MacroRange';
import { MacroEnergyInfo } from './MacroEnergyInfo';

type Props = Readonly<{
  form: UseFormReturn<MacroGoalValues>;
  calories: string;
  mode: MacroMode;
  onModeChange: (mode: MacroMode) => void;
  saving: boolean;
}>;

const macroLabelsEs = {
  carbohydrates: 'Carbohidratos',
  protein: 'Proteínas',
  fats: 'Grasas',
} as const;

const macroColorToken: Record<Macro, 'macro-carbs' | 'macro-protein' | 'macro-fat'> = {
  carbohydrates: 'macro-carbs',
  protein: 'macro-protein',
  fats: 'macro-fat',
};

function macroModeLabel(mode: MacroMode, language: Language) {
  if (mode === 'grams') return getTranslation(language)('nutrition.MacroSplitFields.grams');
  return getTranslation(language)('nutrition.MacroSplitFields.percentages');
}

function unitLabel(mode: MacroMode, language: Language) {
  if (mode === 'grams') return getTranslation(language)('nutrition.MacroSplitFields.grams2');
  return getTranslation(language)('nutrition.MacroSplitFields.percentage');
}

function totalBadgeState(
  values: MacroGoalValues,
  mode: MacroMode,
  invalidAmounts: boolean,
  language: Language,
): { tone: BadgeTone; label: string } {
  if (invalidAmounts) {
    return { tone: 'danger', label: selectCopy(language === 'es', 'Inválido', 'Invalid') };
  }
  if (mode === 'percentages') {
    const total = percentageTotal(values);
    if (total === 100) return { tone: 'success', label: '100% ✓' };
    if (total !== undefined && total > 100)
      return { tone: 'danger', label: `${Math.round(total)}%` };
    const partial = macroFields.reduce((sum, [macro]) => {
      const value = hundredths(values[macro]);
      return value !== undefined ? sum + value / 100 : sum;
    }, 0);
    if (partial > 100) return { tone: 'danger', label: `${Math.round(partial)}%` };
    if (partial > 0) return { tone: 'warning', label: `${Math.round(partial)}% / 100%` };
    return { tone: 'neutral', label: '0% / 100%' };
  }
  const budget = macroBudget(values, 'grams');
  if (!budget) return { tone: 'neutral', label: '—' };
  if (budget.overBudget) return { tone: 'danger', label: `${Math.round(budget.percentage)}%` };
  const pct = Math.round(budget.percentage);
  if (pct >= 99 && pct <= 101) return { tone: 'success', label: '100% ✓' };
  return { tone: 'warning', label: `${pct}%` };
}

export function MacroSplitFields({ form, calories, mode, onModeChange, saving }: Props) {
  const p = usePalette();
  const language = useLanguage();
  const watched = useWatch({ control: form.control });
  const values: MacroGoalValues = {
    calories,
    carbohydrates: watched.carbohydrates ?? '',
    protein: watched.protein ?? '',
    fats: watched.fats ?? '',
  };
  const invalidAmounts = macroFields.some(
    ([macro]) =>
      values[macro] !== '' &&
      (hundredths(values[macro]) === undefined || hundredths(values[macro])! > 99999999),
  );
  const equivalents = convertMacroDraft(values, mode);
  const energy = hundredths(calories);
  const badge = totalBadgeState(values, mode, invalidAmounts, language);

  const updateMacro = (macro: Macro, value: string) => {
    if (mode === 'grams') {
      const balanced = rebalanceGrams(values, macro, value);
      if (!balanced) {
        form.setValue(macro, value, { shouldDirty: true });
        return;
      }
      const percentages = convertMacroDraft({ ...values, ...balanced }, 'grams');
      const normalizedGrams = convertMacroDraft(percentages, 'percentages');
      macroFields.forEach(([field]) =>
        form.setValue(field, normalizedGrams[field], { shouldDirty: true }),
      );
      return;
    }
    const balanced = rebalancePercentages(values, macro, value);
    if (!balanced) {
      form.setValue(macro, value, { shouldDirty: true });
      return;
    }
    macroFields.forEach(([field]) => form.setValue(field, balanced[field], { shouldDirty: true }));
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[textStyles['title-md'], { color: p.ink }]}>
          {getTranslation(language)('nutrition.MacroSplitFields.dailyMacros')}
        </Text>
        <Badge tone={badge.tone} label={badge.label} />
      </View>

      <SegmentedControl
        accessibilityLabel={getTranslation(language)('nutrition.MacroSplitFields.macroEntryMode')}
        disabled={saving}
        value={mode}
        onChange={onModeChange}
        options={[
          { value: 'percentages', label: macroModeLabel('percentages', language) },
          { value: 'grams', label: macroModeLabel('grams', language) },
        ]}
      />

      <View style={[styles.card, { backgroundColor: p['surface-200'], borderColor: p.line }]}>
        {macroFields.map(([macro, englishLabel, factor], index) => {
          const label = language === 'es' ? macroLabelsEs[macro] : englishLabel;
          return (
            <View
              key={macro}
              style={[styles.macro, index > 0 && { borderTopWidth: 1, borderTopColor: p.line }]}
            >
              <View style={styles.row}>
                <View style={styles.name}>
                  <View style={[styles.dot, { backgroundColor: p[macroColorToken[macro]] }]} />
                  <Text style={[textStyles.label, { color: p.ink }]}>{label}</Text>
                  <MacroEnergyInfo label={label} factor={factor} />
                </View>
                <Controller
                  control={form.control}
                  name={macro}
                  render={({ field: input }) => {
                    const amount = hundredths(input.value);
                    const invalid =
                      input.value !== '' && (amount === undefined || amount > 99999999);
                    return (
                      <TextField
                        accessibilityLabel={`${label} ${unitLabel(mode, language)}`}
                        keyboardType="decimal-pad"
                        value={input.value}
                        onChangeText={(value) =>
                          mode === 'grams' ? input.onChange(value) : updateMacro(macro, value)
                        }
                        onBlur={() => {
                          if (mode === 'grams' && input.value !== '')
                            updateMacro(macro, input.value);
                          input.onBlur();
                        }}
                        selectTextOnFocus
                        editable={!saving}
                        invalid={invalid}
                        containerStyle={styles.number}
                        inputStyle={styles.numberInput}
                        trailing={
                          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                            {mode === 'grams' ? 'g' : '%'}
                          </Text>
                        }
                      />
                    );
                  }}
                />
              </View>
              <View style={styles.row}>
                <View style={styles.range}>
                  <Controller
                    control={form.control}
                    name={macro}
                    render={({ field: input }) => {
                      const maximum =
                        mode === 'grams' && energy ? Math.max(0.01, energy / 100 / factor) : 100;
                      return (
                        <MacroRange
                          label={getTranslation(language)('dynamicMessages.range_989af5', {
                            value1: label,
                          })}
                          maximum={maximum}
                          value={Math.min(maximum, (hundredths(input.value) ?? 0) / 100)}
                          onChange={(value) => updateMacro(macro, value.toFixed(2))}
                          onBlur={input.onBlur}
                          disabled={saving}
                        />
                      );
                    }}
                  />
                </View>
                <Text style={[textStyles['body-sm'], styles.equivalent, { color: p['ink-muted'] }]}>
                  {equivalents[macro] || '—'}
                  {mode === 'percentages' ? ' g' : '%'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      {invalidAmounts ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {getTranslation(language)(
            'nutrition.MacroSplitFields.useNonnegativeNumbersWithUpToTwoDecimals',
          )}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing['space-3'] },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
  card: {
    borderRadius: radii['radius-lg'],
    borderWidth: 1,
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-1'],
  },
  macro: { paddingVertical: spacing['space-2'] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing['space-2'], flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: radii['radius-pill'] },
  number: { width: 112, minHeight: sizes['tap-min'], paddingHorizontal: spacing['space-2'] },
  numberInput: {
    minHeight: sizes['tap-min'] - 2,
    paddingVertical: spacing['space-1'],
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  range: { flex: 1 },
  equivalent: { minWidth: 80, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
