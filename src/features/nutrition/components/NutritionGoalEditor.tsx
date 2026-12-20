import type { Language } from '@/i18n/Language';
import { getTranslation } from '@/i18n/catalog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { Controller, useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { selectCopy, useLanguage } from '@/i18n/Language';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { AppAction } from '@/components/AppAction';
import { Badge } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';
import { screenContentStyle } from '@/components/ScreenHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TextField } from '@/components/TextField';
import { getObjective } from '@/features/accounts/api';
import type { Objective } from '@/features/accounts/schemas';
import { sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

import { nutritionApi } from '../api';
import {
  emptyPercentages,
  hundredths,
  macroGrams,
  nutritionDraftGoal,
  macroBudget,
  percentageTotal,
  convertMacroDraft,
  type MacroMode,
  percentagesFromGoal,
  type MacroGoalValues,
} from '../macroSplit';
import { MacroDistribution, type MacroSlice } from './MacroDistribution';
import { MacroSplitFields } from './MacroSplitFields';
import { type NutritionGoal, type NutritionGoalInput } from '../schemas';

const objectives: Record<Objective, string> = {
  build_muscle: 'Build muscle',
  lose_fat: 'Lose fat',
  gain_weight: 'Gain weight',
  maintain_weight: 'Maintain weight',
};
type Values = MacroGoalValues;
const empty: Values = { calories: '', ...emptyPercentages };

type NutritionGoalEditorProps = Readonly<{
  accountId: number;
  onClose: () => void;
  active?: boolean;
  embedded?: boolean;
}>;
type NutritionGoalEditorViewProps = Readonly<{
  form: UseFormReturn<Values>;
  mode: MacroMode;
  onModeChange: (mode: MacroMode) => void;
  loading: boolean;
  failed: boolean;
  currentObjective: Objective | null;
  savedGoal: NutritionGoal | null | undefined;
  saving: boolean;
  mutationFailed: boolean;
  validationError: string;
  embedded: boolean;
  onClose: () => void;
  onRetry: () => void;
  onSave: () => void;
}>;

const objectivesEs: Record<Objective, string> = {
  build_muscle: 'Ganar músculo',
  lose_fat: 'Perder grasa',
  gain_weight: 'Ganar peso',
  maintain_weight: 'Mantener el peso',
};

function savedGoalNote(
  savedGoal: NutritionGoal | null | undefined,
  current: Objective | null,
  language: Language,
) {
  if (!savedGoal || savedGoal.objective === current) return undefined;
  if (savedGoal.objective)
    return language === 'es'
      ? `Guardado para ${objectivesEs[savedGoal.objective]}.`
      : `Saved for ${objectives[savedGoal.objective]}.`;
  return getTranslation(language)('nutrition.NutritionGoalEditor.savedWithoutAnObjective');
}

function liveMacroSlice(
  values: Values,
  mode: MacroMode,
  field: 'protein' | 'carbohydrates' | 'fats',
  factor: 4 | 9,
): MacroSlice {
  const raw = hundredths(values[field]);
  const energy = hundredths(values.calories);
  if (raw === undefined || raw > 99999999) return { grams: null, percent: null };
  if (mode === 'percentages') {
    const percent = raw / 100;
    const grams = macroGrams(values.calories, values[field], factor) ?? null;
    return { grams, percent };
  }
  const grams = raw / 100;
  const percent = energy && energy <= 99999999 ? ((grams * factor) / (energy / 100)) * 100 : null;
  return { grams, percent };
}

type NutritionGoalFormProps = Readonly<{
  form: UseFormReturn<Values>;
  mode: MacroMode;
  onModeChange: (mode: MacroMode) => void;
  currentObjective: Objective | null;
  note?: string;
  errorMessage: string;
  saving: boolean;
  onSave: () => void;
}>;

function NutritionGoalForm({
  form,
  mode,
  onModeChange,
  currentObjective,
  note,
  errorMessage,
  saving,
  onSave,
}: NutritionGoalFormProps) {
  const p = usePalette();
  const language = useLanguage();
  const calories = useWatch({ control: form.control, name: 'calories' });
  const percentages = useWatch({ control: form.control });
  const values: Values = {
    calories,
    carbohydrates: percentages.carbohydrates ?? '',
    protein: percentages.protein ?? '',
    fats: percentages.fats ?? '',
  };
  const budget = macroBudget(values, mode);
  const validSplit = nutritionDraftGoal(values, mode);
  const disabled =
    !currentObjective ||
    saving ||
    !validSplit ||
    budget?.overBudget ||
    (mode === 'percentages' && percentageTotal(values) !== 100);
  const energy = hundredths(calories);
  const invalidCalories = calories !== '' && (!energy || energy > 99999999);
  const objectiveLabel = currentObjective
    ? selectCopy(language === 'es', objectivesEs[currentObjective], objectives[currentObjective])
    : getTranslation(language)('nutrition.NutritionGoalEditor.chooseAnObjectiveFirst');

  const proteinSlice = liveMacroSlice(values, mode, 'protein', 4);
  const carbsSlice = liveMacroSlice(values, mode, 'carbohydrates', 4);
  const fatsSlice = liveMacroSlice(values, mode, 'fats', 9);

  return (
    <View style={styles.formStack}>
      <SurfaceCard style={styles.previewCard}>
        <View style={styles.previewHeader}>
          <Badge
            tone={currentObjective ? 'brand' : 'warning'}
            icon={currentObjective ? 'flag-outline' : 'alert-circle-outline'}
            label={objectiveLabel}
          />
          {energy && !invalidCalories ? (
            <Text style={[textStyles.label, styles.tabular, { color: p['brand-ink'] }]}>
              {Math.round(energy / 100)} kcal
            </Text>
          ) : null}
        </View>
        <MacroDistribution protein={proteinSlice} carbohydrates={carbsSlice} fats={fatsSlice} />
        {note ? (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {note} {getTranslation(language)('nutrition.NutritionGoalEditor.reviewBeforeSaving')}
          </Text>
        ) : null}
      </SurfaceCard>

      <SurfaceCard style={styles.caloriesCard}>
        <View style={styles.calories}>
          <View style={styles.calorieCopy}>
            <Text style={[textStyles.label, { color: p.ink }]}>
              {getTranslation(language)('nutrition.NutritionGoalEditor.dailyCalories')}
            </Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {getTranslation(language)('nutrition.NutritionGoalEditor.kcalDay')}
            </Text>
          </View>
          <Controller
            control={form.control}
            name="calories"
            render={({ field: input }) => (
              <TextField
                accessibilityLabel={getTranslation(language)(
                  'nutrition.NutritionGoalEditor.dailyCalorieGoal',
                )}
                keyboardType="decimal-pad"
                value={input.value}
                editable={!saving}
                onChangeText={input.onChange}
                onBlur={input.onBlur}
                invalid={Boolean(invalidCalories)}
                containerStyle={styles.calorieInput}
                inputStyle={styles.compactInput}
              />
            )}
          />
        </View>
        {invalidCalories ? (
          <Text style={[textStyles['body-sm'], { color: p.danger }]}>
            {getTranslation(language)(
              'nutrition.NutritionGoalEditor.enterDailyCaloriesFrom001To99999999WithUpToTwoDecimals',
            )}
          </Text>
        ) : null}
      </SurfaceCard>

      <MacroSplitFields
        form={form}
        calories={calories}
        mode={mode}
        onModeChange={onModeChange}
        saving={saving}
      />

      {mode === 'percentages' && budget && !budget.overBudget && percentageTotal(values) !== 100 ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {getTranslation(language)('nutrition.NutritionGoalEditor.percentagesMustTotal100ToSave')}
        </Text>
      ) : null}
      {errorMessage ? (
        <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
          {errorMessage}
        </Text>
      ) : null}

      <AppAction
        variant="primary"
        label={
          saving
            ? getTranslation(language)('nutrition.NutritionGoalEditor.saving')
            : getTranslation(language)('nutrition.NutritionGoalEditor.saveGoal')
        }
        disabled={disabled}
        onPress={onSave}
      />
    </View>
  );
}

function NutritionGoalEditorView({
  form,
  mode,
  onModeChange,
  loading,
  failed,
  currentObjective,
  savedGoal,
  saving,
  mutationFailed,
  validationError,
  embedded,
  onClose,
  onRetry,
  onSave,
}: NutritionGoalEditorViewProps) {
  const p = usePalette();
  const language = useLanguage();
  const note = savedGoalNote(savedGoal, currentObjective, language);
  let errorMessage = validationError;
  if (!errorMessage && mutationFailed)
    errorMessage = getTranslation(language)(
      'nutrition.NutritionGoalEditor.couldNotSaveYourGoalTryAgain',
    );

  const body = (
    <>
      {loading ? (
        <Text style={[textStyles.body, { color: p.ink }]}>
          {getTranslation(language)('nutrition.NutritionGoalEditor.loadingGoal')}
        </Text>
      ) : null}
      {failed ? (
        <SurfaceCard>
          <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
            {getTranslation(language)(
              'nutrition.NutritionGoalEditor.couldNotLoadYourNutritionGoal',
            )}
          </Text>
          <AppAction
            variant="neutral"
            label={getTranslation(language)('nutrition.NutritionGoalEditor.retryLoadingGoal')}
            onPress={onRetry}
          />
        </SurfaceCard>
      ) : null}
      {!loading && !failed ? (
        <NutritionGoalForm
          form={form}
          mode={mode}
          onModeChange={onModeChange}
          currentObjective={currentObjective}
          note={note}
          errorMessage={errorMessage}
          saving={saving}
          onSave={onSave}
        />
      ) : null}
    </>
  );

  if (embedded) return body;

  const backText = savedGoal
    ? getTranslation(language)('nutrition.NutritionGoalEditor.back')
    : getTranslation(language)('nutrition.NutritionGoalEditor.setUpLater');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: p['surface-100'] }]}>
      <PageHeader
        sticky
        title={getTranslation(language)('nutrition.NutritionGoalEditor.nutritionGoal')}
        onBack={onClose}
        backLabel={backText}
        navigationLabel={backText}
        disabled={saving}
      />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[screenContentStyle, styles.content]}
          keyboardShouldPersistTaps="handled"
        >
          {body}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function NutritionGoalEditor(props: NutritionGoalEditorProps) {
  return <AccountNutritionGoalEditor key={props.accountId} {...props} />;
}

function AccountNutritionGoalEditor({
  accountId,
  onClose,
  active = true,
  embedded = false,
}: NutritionGoalEditorProps) {
  const language = useLanguage();
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ['nutrition', accountId, 'goal'],
    queryFn: ({ signal }) => nutritionApi.goal(signal),
    retry: false,
  });
  const objective = useQuery({
    queryKey: ['accounts', accountId, 'objective'],
    queryFn: ({ signal }) => getObjective(signal),
    retry: false,
  });
  const form = useForm<Values>({ defaultValues: empty });
  const [mode, setMode] = React.useState<MacroMode>('percentages');
  const hydrated = React.useRef(false);
  React.useEffect(() => {
    if (query.data && !hydrated.current) {
      const percentages = {
        calories: String(query.data.calories),
        ...percentagesFromGoal(query.data),
      };
      form.reset(percentages);
      hydrated.current = true;
    }
  }, [query.data, form]);
  const mutation = useMutation({
    mutationFn: (input: NutritionGoalInput) =>
      query.data ? nutritionApi.updateGoal(input) : nutritionApi.createGoal(input),
    onSuccess: (goal) => {
      cache.setQueryData(['nutrition', accountId, 'goal'], goal);
      onClose();
    },
  });
  const busy = React.useRef(false);
  const [validationError, setValidationError] = React.useState('');
  useHardwareBack(() => {
    if (!mutation.isPending) onClose();
    return true;
  }, active && !embedded);
  const current = objective.data?.objective;
  function save(values: Values) {
    if (busy.current || mutation.isPending || !current) return;
    const input = nutritionDraftGoal(values, mode);
    const budget = macroBudget(values, mode);
    if (
      !input ||
      budget?.overBudget ||
      (mode === 'percentages' && percentageTotal(values) !== 100)
    ) {
      setValidationError(
        getTranslation(language)(
          'nutrition.NutritionGoalEditor.enterValidAmountsWithinYourCalorieBudget',
        ),
      );
      return;
    }
    setValidationError('');
    busy.current = true;
    mutation.mutate(input, {
      onSettled: () => {
        busy.current = false;
      },
    });
  }
  return (
    <NutritionGoalEditorView
      form={form}
      mode={mode}
      onModeChange={(next) => {
        if (next === mode || busy.current) return;
        const values = form.getValues();
        form.reset(convertMacroDraft(values, mode));
        setValidationError('');
        setMode(next);
      }}
      loading={query.isPending || objective.isPending}
      failed={query.isError || objective.isError}
      currentObjective={current ?? null}
      savedGoal={query.data}
      saving={mutation.isPending}
      mutationFailed={mutation.isError}
      validationError={validationError}
      embedded={embedded}
      onClose={onClose}
      onRetry={() => {
        void query.refetch();
        void objective.refetch();
      }}
      onSave={() => {
        void form.handleSubmit(save)();
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    gap: spacing['space-4'],
    paddingTop: spacing['space-4'],
    paddingBottom: spacing['space-6'],
  },
  formStack: { gap: spacing['space-4'] },
  previewCard: { gap: spacing['space-3'] },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
  caloriesCard: { gap: spacing['space-2'] },
  calories: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-3'],
  },
  calorieCopy: { gap: spacing['space-1'], flexShrink: 1 },
  calorieInput: { width: 144, minHeight: sizes['tap-min'] },
  compactInput: {
    minHeight: sizes['tap-min'] - 2,
    paddingVertical: spacing['space-1'],
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  tabular: { fontVariant: ['tabular-nums'] },
});
