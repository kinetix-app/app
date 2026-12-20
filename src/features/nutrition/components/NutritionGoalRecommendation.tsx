import type { Language } from '@/i18n/Language';
import { getTranslation } from '@/i18n/catalog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { selectCopy, useLanguage } from '@/i18n/Language';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { Badge } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';
import { screenContentStyle } from '@/components/ScreenHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TabBar } from '@/components/TabBar';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { nutritionApi } from '../api';
import { MacroDistribution } from './MacroDistribution';
import { NutritionGoalEditor } from './NutritionGoalEditor';

const objectiveLabels = {
  lose_fat: 'Lose fat',
  build_muscle: 'Build muscle',
  gain_weight: 'Gain weight',
  maintain_weight: 'Maintain weight',
};

const weeklyActivityLabels: Record<string, string> = {
  '1.2': 'Sedentary',
  '1.375': 'Light',
  '1.55': 'Moderate',
  '1.725': 'High',
  '1.9': 'Very high',
};

const objectiveLabelsEs = {
  lose_fat: 'Perder grasa',
  build_muscle: 'Ganar músculo',
  gain_weight: 'Ganar peso',
  maintain_weight: 'Mantener el peso',
} as const;

const activityLabelsEs: Record<string, string> = {
  '1.2': 'Sedentaria',
  '1.375': 'Ligera',
  '1.55': 'Moderada',
  '1.725': 'Alta',
  '1.9': 'Muy alta',
};

const reasonLabelsEs: Record<string, string> = {
  incomplete_profile: 'Completa tu perfil y selecciona un objetivo para obtener una sugerencia.',
  underage: 'Las sugerencias automáticas están disponibles para mayores de 18 años.',
  measurements_need_assessment:
    'Tus medidas requieren una evaluación individual antes de establecer un objetivo.',
  missing_sex_or_activity: 'Actualiza tu sexo y nivel de actividad en Perfil.',
  estimate_needs_assessment:
    'Esta estimación requiere una evaluación individual antes de establecer un objetivo.',
};

const reasonTextEs: Record<string, string> = {
  'Complete your profile and select an objective to get a suggestion.':
    reasonLabelsEs.incomplete_profile,
  'Automatic suggestions are available for adults aged 18 or older.': reasonLabelsEs.underage,
  'Your measurements need an individual assessment before setting a target.':
    reasonLabelsEs.measurements_need_assessment,
  'Update your sex and activity level in Profile.': reasonLabelsEs.missing_sex_or_activity,
  'This estimate needs an individual assessment before setting a target.':
    reasonLabelsEs.estimate_needs_assessment,
};

const missingLabelsEs: Record<string, string> = {
  activity_level: 'nivel de actividad',
  age: 'edad',
  height_cm: 'altura',
  weight_kg: 'peso',
  objective: 'objetivo',
  sex: 'sexo',
  weight: 'peso',
  height: 'altura',
  birth_date: 'fecha de nacimiento',
};

type PlanTab = 'recommended' | 'custom';
type RecommendationData = Awaited<ReturnType<typeof nutritionApi.recommendation>>;
type SavedGoal = Awaited<ReturnType<typeof nutritionApi.goal>>;

function formatKcal(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(value));
}

function objectiveLabel(objective: RecommendationData['objective'], language: Language) {
  if (!objective)
    return getTranslation(language)('nutrition.NutritionGoalRecommendation.dailyTarget');
  return language === 'es' ? objectiveLabelsEs[objective] : objectiveLabels[objective];
}

function activityLabel(factor: number | null, language: Language) {
  return language === 'es'
    ? (activityLabelsEs[String(factor)] ?? 'Sin definir')
    : (weeklyActivityLabels[String(factor)] ?? 'Not set');
}

function deltaChipLabel(data: RecommendationData, language: Language) {
  const activity = activityLabel(data.activity_factor, language);
  const percent = data.adjustment_percent;
  if (percent === null || percent === undefined) return activity;
  if (percent === 0) return `${activity} · TDEE 0%`;
  const sign = percent > 0 ? '+' : '';
  return `${activity} · ${sign}${percent}% TDEE`;
}

function savedComparisonPill(suggestion: number, saved: number, language: Language) {
  const currentPrefix = selectCopy(language === 'es', 'Actual', 'Current');
  const base = `${currentPrefix}: ${formatKcal(saved)} kcal`;
  if (saved === suggestion) {
    return `${base} · ${selectCopy(language === 'es', 'Igual', 'Matches')}`;
  }
  const diff = Math.round(suggestion - saved);
  const sign = diff > 0 ? '+' : '';
  return `${base} (${sign}${formatKcal(diff)} kcal)`;
}

function translatedReason(data: RecommendationData, language: Language) {
  if (language !== 'es') return data.reason;
  if (data.reason_code && reasonLabelsEs[data.reason_code]) return reasonLabelsEs[data.reason_code];
  return data.reason ? (reasonTextEs[data.reason] ?? data.reason) : data.reason;
}

function translatedMissingField(field: string, language: Language) {
  if (language !== 'es') return field.replaceAll('_', ' ');
  return missingLabelsEs[field] ?? field.replaceAll('_', ' ');
}

function adjustmentText(percent: number | null, language: Language): string {
  if (percent === 0)
    return getTranslation(language)(
      'nutrition.NutritionGoalRecommendation.caloriesToMaintainYourWeight',
    );
  const direction = Number(percent) < 0 ? 'fewer' : 'more';
  const localizedDirection = selectCopy(
    language === 'es',
    Number(percent) < 0 ? 'menos' : 'más',
    direction,
  );
  return getTranslation(language)('dynamicMessages.caloriesForYourGoal_2a23a6', {
    value1: Math.abs(percent ?? 0),
    value2: localizedDirection,
  });
}

function macroPercent(grams: number, factor: 4 | 9, calories: number) {
  if (calories <= 0) return 0;
  return ((grams * factor) / calories) * 100;
}

function RecommendationContent({
  data,
  saved,
  eligible,
  setEligible,
  pending,
  onAccept,
  onOpenCustom,
  onOpenDisclaimer,
}: Readonly<{
  data: RecommendationData;
  saved: SavedGoal | undefined;
  eligible: boolean;
  setEligible: (value: boolean) => void;
  pending: boolean;
  onAccept: () => void;
  onOpenCustom: () => void;
  onOpenDisclaimer: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const goal = data.goal;

  if (!data.available || !goal) {
    return (
      <SurfaceCard>
        <Text style={[textStyles.body, { color: p.ink }]}>{translatedReason(data, language)}</Text>
        {data.missing_fields.length ? (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {getTranslation(language)('nutrition.NutritionGoalRecommendation.missing')}{' '}
            {data.missing_fields.map((field) => translatedMissingField(field, language)).join(', ')}
            .{' '}
            {getTranslation(language)(
              'nutrition.NutritionGoalRecommendation.updateTheseInProfileThenReturnHere',
            )}
          </Text>
        ) : null}
        <AppAction
          variant="positive"
          label={getTranslation(language)('nutrition.NutritionGoalRecommendation.enterManually')}
          disabled={pending}
          onPress={onOpenCustom}
        />
      </SurfaceCard>
    );
  }

  return (
    <View style={styles.stack}>
      <SurfaceCard style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.calorieHeadline}>
            <Text style={[textStyles['metric-lg'], { color: p['brand-ink'] }]}>
              {formatKcal(goal.calories)}
            </Text>
            <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
              {getTranslation(language)('nutrition.NutritionGoalRecommendation.kcalDay')}
            </Text>
          </View>
          <View style={styles.pillsRow}>
            <Badge
              tone="brand"
              icon="flag-outline"
              label={objectiveLabel(data.objective, language)}
            />
            <Badge tone="neutral" icon="flash-outline" label={deltaChipLabel(data, language)} />
          </View>
        </View>

        <MacroDistribution
          protein={{
            grams: goal.protein,
            percent: macroPercent(goal.protein, 4, goal.calories),
          }}
          carbohydrates={{
            grams: goal.carbohydrates,
            percent: macroPercent(goal.carbohydrates, 4, goal.calories),
          }}
          fats={{
            grams: goal.fats,
            percent: macroPercent(goal.fats, 9, goal.calories),
          }}
        />

        {saved ? (
          <View
            style={[
              styles.comparisonPill,
              { backgroundColor: p['surface-300'], borderColor: p.line },
            ]}
          >
            <Ionicons name="swap-horizontal-outline" size={16} color={p['ink-muted']} />
            <Text
              numberOfLines={1}
              style={[textStyles['body-sm'], styles.tabular, { color: p.ink, flexShrink: 1 }]}
            >
              {savedComparisonPill(goal.calories, saved.calories, language)}
            </Text>
          </View>
        ) : null}
      </SurfaceCard>

      <SurfaceCard style={styles.confirmCard}>
        <View style={styles.confirmRow}>
          <Switch
            accessibilityLabel={getTranslation(language)(
              'nutrition.NutritionGoalRecommendation.thisAdultEstimateIsAppropriateForMe',
            )}
            value={eligible}
            onValueChange={setEligible}
            disabled={pending}
          />
          <Text style={[textStyles['body-sm'], { color: p.ink, flex: 1 }]}>
            {getTranslation(language)(
              'nutrition.NutritionGoalRecommendation.notPregnantOrBreastfeedingNoPrescribedDiet',
            )}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={selectCopy(
              language === 'es',
              'Detalles del aviso de salud',
              'Health disclaimer details',
            )}
            onPress={onOpenDisclaimer}
            style={({ pressed }) => [styles.infoButton, { opacity: pressed ? 0.65 : 1 }]}
          >
            <Ionicons name="help-circle-outline" size={22} color={p['ink-muted']} />
          </Pressable>
        </View>
      </SurfaceCard>

      <AppAction
        variant="primary"
        label={
          pending
            ? getTranslation(language)('nutrition.NutritionGoalRecommendation.saving')
            : getTranslation(language)('nutrition.NutritionGoalRecommendation.acceptSuggestion')
        }
        disabled={!eligible || pending}
        onPress={onAccept}
      />
    </View>
  );
}

export function NutritionGoalRecommendation(
  props: Readonly<{
    accountId: number;
    onClose: () => void;
    active?: boolean;
  }>,
) {
  return <Recommendation key={props.accountId} {...props} />;
}

function Recommendation({
  accountId,
  onClose,
  active = true,
}: Readonly<{
  accountId: number;
  onClose: () => void;
  active?: boolean;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const cache = useQueryClient();
  const [tab, setTab] = React.useState<PlanTab>('recommended');
  const [eligible, setEligible] = React.useState(false);
  const [disclaimerOpen, setDisclaimerOpen] = React.useState(false);
  const busy = React.useRef(false);
  const recommendation = useQuery({
    queryKey: ['nutrition', accountId, 'recommendation'],
    queryFn: ({ signal }) => nutritionApi.recommendation(signal),
    retry: false,
    staleTime: 0,
  });
  const saved = useQuery({
    queryKey: ['nutrition', accountId, 'goal'],
    queryFn: ({ signal }) => nutritionApi.goal(signal),
    retry: false,
  });
  const accept = useMutation({
    mutationFn: async () => {
      const goal = recommendation.data?.goal;
      if (!goal) throw new Error('No suggestion available');
      return saved.data ? nutritionApi.updateGoal(goal) : nutritionApi.createGoal(goal);
    },
    onSuccess: (goal) => {
      cache.setQueryData(['nutrition', accountId, 'goal'], goal);
      onClose();
    },
    onSettled: () => {
      busy.current = false;
    },
  });
  useHardwareBack(() => {
    if (disclaimerOpen) {
      setDisclaimerOpen(false);
      return true;
    }
    if (!accept.isPending) onClose();
    return true;
  }, active);

  const data = recommendation.data;
  const loading = recommendation.isPending || saved.isPending;
  const failed = recommendation.isError || saved.isError;
  const backLabel = getTranslation(language)('nutrition.NutritionGoalRecommendation.back');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: p['surface-100'] }]}>
      <View
        aria-hidden={disclaimerOpen}
        accessibilityElementsHidden={disclaimerOpen}
        importantForAccessibility={disclaimerOpen ? 'no-hide-descendants' : 'auto'}
        style={styles.screen}
      >
        <PageHeader
          sticky
          title={getTranslation(language)(
            'nutrition.NutritionGoalRecommendation.yourNutritionPlan',
          )}
          subtitle={getTranslation(language)(
            'nutrition.NutritionGoalRecommendation.yourSuggestedDailyCaloriesAndMacros',
          )}
          onBack={onClose}
          backLabel={backLabel}
          navigationLabel={backLabel}
          disabled={accept.isPending}
        />
        <View style={[styles.tabWrapper, { backgroundColor: p['surface-100'] }]}>
          <TabBar
            accessibilityLabel={selectCopy(
              language === 'es',
              'Modo del plan nutricional',
              'Nutrition plan mode',
            )}
            options={[
              {
                value: 'recommended',
                label: selectCopy(language === 'es', 'Recomendado', 'Recommended'),
              },
              {
                value: 'custom',
                label: selectCopy(language === 'es', 'Personalizado', 'Custom'),
              },
            ]}
            value={tab}
            onChange={(next) => {
              if (!accept.isPending) setTab(next);
            }}
          />
        </View>

        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={[screenContentStyle, styles.content]}
            keyboardShouldPersistTaps="handled"
          >
            {tab === 'recommended' ? (
              <>
                {loading ? (
                  <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
                    {getTranslation(language)(
                      'nutrition.NutritionGoalRecommendation.calculatingYourSuggestion',
                    )}
                  </Text>
                ) : null}
                {failed ? (
                  <SurfaceCard>
                    <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
                      {getTranslation(language)(
                        'nutrition.NutritionGoalRecommendation.couldNotLoadYourSuggestion',
                      )}
                    </Text>
                    <AppAction
                      variant="neutral"
                      label={getTranslation(language)(
                        'nutrition.NutritionGoalRecommendation.retry',
                      )}
                      onPress={() => {
                        void recommendation.refetch();
                        void saved.refetch();
                      }}
                    />
                  </SurfaceCard>
                ) : null}
                {!loading && !failed && data ? (
                  <RecommendationContent
                    data={data}
                    saved={saved.data}
                    eligible={eligible}
                    setEligible={setEligible}
                    pending={accept.isPending}
                    onAccept={() => {
                      if (busy.current) return;
                      busy.current = true;
                      accept.mutate();
                    }}
                    onOpenCustom={() => setTab('custom')}
                    onOpenDisclaimer={() => setDisclaimerOpen(true)}
                  />
                ) : null}
                {accept.isError ? (
                  <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
                    {getTranslation(language)(
                      'nutrition.NutritionGoalRecommendation.couldNotSaveYourGoalTryAgain',
                    )}
                  </Text>
                ) : null}
              </>
            ) : (
              <NutritionGoalEditor
                accountId={accountId}
                active={active}
                onClose={onClose}
                embedded
              />
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>

      {disclaimerOpen && data ? (
        <AppDialog
          title={selectCopy(language === 'es', 'Sobre esta estimación', 'About this estimate')}
          onClose={() => setDisclaimerOpen(false)}
        >
          <View style={styles.dialogBody}>
            <Text style={[textStyles.body, { color: p.ink }]}>
              {getTranslation(language)(
                'nutrition.NutritionGoalRecommendation.aStartingEstimateReviewYourProgressIn24Weeks',
              )}
            </Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {getTranslation(language)(
                'nutrition.NutritionGoalRecommendation.forHealthyAdultsIncludesExerciseCalories',
              )}
            </Text>
            <Text style={[textStyles['body-sm'], styles.tabular, { color: p['ink-muted'] }]}>
              {getTranslation(language)('nutrition.NutritionGoalRecommendation.maintenance')}{' '}
              {formatKcal(data.maintenance_calories ?? 0)}{' '}
              {getTranslation(language)('nutrition.NutritionGoalRecommendation.kcalDay')} ·{' '}
              {adjustmentText(data.adjustment_percent, language)}
            </Text>
            {saved.data ? (
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                {getTranslation(language)(
                  'nutrition.NutritionGoalRecommendation.thisReplacesYourCurrentTargets',
                )}
              </Text>
            ) : null}
            <AppAction
              variant="neutral"
              compact
              label={selectCopy(language === 'es', 'Entendido', 'Got it')}
              onPress={() => setDisclaimerOpen(false)}
            />
          </View>
        </AppDialog>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabWrapper: {
    paddingHorizontal: spacing['space-4'],
  },
  content: {
    gap: spacing['space-4'],
    paddingTop: spacing['space-4'],
    paddingBottom: spacing['space-6'],
  },
  stack: { gap: spacing['space-4'] },
  heroCard: { gap: spacing['space-4'] },
  heroTop: { gap: spacing['space-3'] },
  calorieHeadline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing['space-2'],
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing['space-2'],
  },
  comparisonPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-2'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
  },
  confirmCard: { paddingVertical: spacing['space-3'] },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
  },
  infoButton: {
    minWidth: sizes['tap-min'],
    minHeight: sizes['tap-min'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogBody: { gap: spacing['space-3'] },
  tabular: { fontVariant: ['tabular-nums'] },
});
