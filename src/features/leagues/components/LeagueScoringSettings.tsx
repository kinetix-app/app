import { AnchoredPicker } from '@/components/AnchoredPicker';
import { useLanguage, useTranslation } from '@/i18n/Language';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  dailyWorkoutLimits,
  minimumWorkoutMinutes,
  scoringFormulaSchema,
  type ScoringRules,
} from '../schemas';
import {
  dailyWorkoutLimitLabel,
  minimumWorkoutLabel,
  scoringFormulaExplanation,
  scoringFormulaLabel,
} from '../scoringRules';
import { LeagueFormulaDialog } from './LeagueFormulaInfo';

export function LeagueScoringSettings({
  value,
  onChange,
  disabled,
}: Readonly<{ value: ScoringRules; onChange: (value: ScoringRules) => void; disabled: boolean }>) {
  const language = useLanguage();
  const t = useTranslation();
  const p = usePalette();
  const [formulaOpen, setFormulaOpen] = useState(false);
  const labelStyle = [textStyles.label, { color: p.ink }];
  const settings = { disabled, closeLabel: t('leagues.closeScoringMenu') };
  return (
    <View style={{ gap: spacing['space-3'] }}>
      <Text style={labelStyle}>{t('leagues.scoringFormula')}</Text>
      <AnchoredPicker
        {...settings}
        selection={value.formula}
        options={scoringFormulaSchema.options.map((formula) => ({
          value: formula,
          label: scoringFormulaLabel(formula, language),
          detail: scoringFormulaExplanation(formula, language),
        }))}
        onSelect={(formula) => onChange({ ...value, formula })}
        labelPrefix={t('leagues.scoringFormula')}
        fallbackLabel={t('leagues.scoringFormula')}
        icon="calculator-outline"
        triggerAction={{
          label: t('leagues.aboutScoringFormula', {
            formula: scoringFormulaLabel(value.formula, language),
          }),
          icon: 'information-circle-outline',
          onPress: () => setFormulaOpen(true),
        }}
        showTriggerDetail={false}
      />
      <Text style={labelStyle}>{t('leagues.minimumWorkoutDuration')}</Text>
      <AnchoredPicker
        {...settings}
        selection={value.minimum_workout_minutes}
        options={minimumWorkoutMinutes.map((minutes) => ({
          value: minutes,
          label: minimumWorkoutLabel(minutes, language),
        }))}
        onSelect={(minutes) => onChange({ ...value, minimum_workout_minutes: minutes })}
        labelPrefix={t('leagues.minimumWorkoutDuration')}
        fallbackLabel={t('leagues.minimumWorkoutDuration')}
        icon="time-outline"
      />
      <Text style={labelStyle}>{t('leagues.dailyWorkoutLimit')}</Text>
      <AnchoredPicker
        {...settings}
        selection={value.daily_workout_limit}
        options={dailyWorkoutLimits.map((limit) => ({
          value: limit,
          label: dailyWorkoutLimitLabel(limit, language),
        }))}
        onSelect={(limit) => onChange({ ...value, daily_workout_limit: limit })}
        labelPrefix={t('leagues.dailyWorkoutLimit')}
        fallbackLabel={t('leagues.dailyWorkoutLimit')}
        icon="flash-outline"
      />
      {formulaOpen ? (
        <LeagueFormulaDialog
          formula={value.formula}
          rules={value}
          onClose={() => setFormulaOpen(false)}
        />
      ) : null}
    </View>
  );
}
