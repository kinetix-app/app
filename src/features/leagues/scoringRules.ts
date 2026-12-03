import { getTranslation } from '@/i18n/catalog';
import type { Language } from '@/i18n/Language';
import type { ScoringFormula, ScoringRules } from './schemas';

export function scoringFormulaLabel(formula: ScoringFormula, language: Language) {
  return getTranslation(language)(`leagues.formula_${formula}`);
}

export function scoringFormulaShortDescription(formula: ScoringFormula, language: Language) {
  return getTranslation(language)(`leagues.formulaSummary_${formula}`);
}

export function scoringFormulaExplanation(formula: ScoringFormula, language: Language) {
  return getTranslation(language)(`leagues.formulaHelp_${formula}`);
}

export function minimumWorkoutLabel(
  minutes: ScoringRules['minimum_workout_minutes'],
  language: Language,
) {
  const t = getTranslation(language);
  return minutes === 0
    ? t('leagues.noMinimumWorkout')
    : t('leagues.workoutMinutes', { count: minutes });
}

export function dailyWorkoutLimitLabel(
  limit: ScoringRules['daily_workout_limit'],
  language: Language,
) {
  const t = getTranslation(language);
  return limit === null
    ? t('leagues.unlimitedWorkouts')
    : t('leagues.workoutCount', { count: limit });
}

export function sameScoringRules(first: ScoringRules, second: ScoringRules) {
  return (
    first.formula === second.formula &&
    first.minimum_workout_minutes === second.minimum_workout_minutes &&
    first.daily_workout_limit === second.daily_workout_limit
  );
}

export function dailyCreditSummary(rules: ScoringRules, language: Language) {
  return getTranslation(language)('leagues.dailyCreditSummary', {
    minimum: minimumWorkoutLabel(rules.minimum_workout_minutes, language),
    limit: dailyWorkoutLimitLabel(rules.daily_workout_limit, language),
  });
}
