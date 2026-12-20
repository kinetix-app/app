import Ionicons from '@expo/vector-icons/Ionicons';
import { useLanguage, useLanguagePreview, useTranslation, type Language } from '@/i18n/Language';
import { getTranslation } from '@/i18n/catalog';
import React, { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  Controller,
  useForm,
  useWatch,
  type FieldErrors,
  type UseFormReturn,
} from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnchoredPicker, type PickerOption } from '@/components/AnchoredPicker';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { SelectableOption } from '@/components/SelectableOption';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TextField } from '@/components/TextField';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { apiClient } from '@/services/apiClient';
import { createImageFormData } from '@/services/imagePicker';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { removeProfilePicture, updateProfile, uploadProfilePicture } from '../api';
import type { Account } from '../schemas';
import {
  displayHeight,
  displayWeight,
  profileDefaults,
  profileFormSchema,
  savedHeight,
  savedWeight,
  type ProfileFormValues,
} from '../profileForm';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfilePictureEditor, type ProfilePictureDraft } from './ProfilePictureEditor';
import { setupStyles as s } from './SetupUI';

const profileErrors: Record<string, string> = {
  'Enter your name.': 'Introduce tu nombre.',
  'Enter your age in years.': 'Introduce tu edad en años.',
  'Enter an age from 1 to 120.': 'Introduce una edad entre 1 y 120 años.',
  'Enter a positive weight with at most two decimals.':
    'Introduce un peso positivo con dos decimales como máximo.',
  'Weight must be greater than 0 and at most 1000 kg.':
    'El peso debe ser mayor que 0 y no superar 1000 kg.',
  'Enter a height greater than 0 and at most 300 cm, with at most two decimals.':
    'Introduce una altura mayor que 0 y no superior a 300 cm, con dos decimales como máximo.',
  'Enter whole feet from 0 to 9.': 'Introduce pies enteros entre 0 y 9.',
  'Enter inches from 0 to less than 12, with at most two decimals.':
    'Introduce pulgadas desde 0 hasta menos de 12, con dos decimales como máximo.',
  'Total height must be greater than 0 and at most 300 cm.':
    'La altura total debe ser mayor que 0 y no superar 300 cm.',
  'Choose Male or Female.': 'Elige hombre o mujer.',
  'Choose your usual activity level.': 'Elige tu nivel de actividad habitual.',
  'Choose Metric or Imperial.': 'Elige métrico o imperial.',
};

function localError(message: string | undefined, es: boolean) {
  return message && es ? (profileErrors[message] ?? message) : message;
}

const fields = [
  ['display_name', 'Name'],
  ['age', 'Age (years)'],
  ['height_cm', 'Height (cm)'],
  ['height_ft', 'Height (feet)'],
  ['height_in', 'Height (inches)'],
  ['weight', 'Weight'],
] as const;

type ProfileEditorProps = Readonly<{
  account: Account;
  onSaved: (account: Account) => void;
  onCancel?: () => void;
  active?: boolean;
  mode?: 'onboarding' | 'edit';
}>;
type ProfileFieldName = (typeof fields)[number][0];
type ProfileFormApi = Pick<UseFormReturn<ProfileFormValues>, 'control' | 'getValues' | 'setValue'>;

const languageOptions: readonly PickerOption<Language>[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
];

function currentStepIssues(values: ProfileFormValues, currentFields: string[]) {
  const parsed = profileFormSchema.safeParse(values);
  if (parsed.success) return [];
  return parsed.error.issues.filter((issue) => currentFields.includes(String(issue.path[0])));
}

function submittedProfileValues(
  raw: ProfileFormValues,
  setError: (name: keyof ProfileFormValues, error: { message: string }) => void,
  mode: 'onboarding' | 'edit',
): ProfileFormValues | undefined {
  const parsed = profileFormSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const relevant =
    mode === 'edit'
      ? parsed.error.issues.filter((issue) => issue.path[0] !== 'activity_level')
      : parsed.error.issues;
  if (!relevant.length) return { ...raw, display_name: raw.display_name.trim() };
  relevant.forEach((issue) =>
    setError(issue.path[0] as keyof ProfileFormValues, { message: issue.message }),
  );
  return undefined;
}

async function applyPictureDraft(
  draft: ProfilePictureDraft,
  appliedDraft: { current: ProfilePictureDraft | undefined },
  setPhotoAccount: (account: Account) => void,
) {
  if (appliedDraft.current === draft) return;
  if (draft.kind === 'select') {
    setPhotoAccount(await uploadProfilePicture(createImageFormData(draft.asset, 'profile.jpg')));
  } else if (draft.kind === 'remove') {
    setPhotoAccount(await removeProfilePicture());
  }
  appliedDraft.current = draft;
}

function shouldShowField(
  name: ProfileFieldName,
  step: number,
  unit: ProfileFormValues['measurement_system'],
) {
  if (step === 0) return name === 'display_name';
  if (step !== 1) return false;
  if (name === 'age') return true;
  if (!unit || name === 'display_name') return false;
  if (unit === 'metric') return name !== 'height_ft' && name !== 'height_in';
  return name !== 'height_cm';
}

function displayFieldLabel(
  name: ProfileFieldName,
  label: string,
  unit: ProfileFormValues['measurement_system'],
) {
  if (name !== 'weight' || !unit) return label;
  return unit === 'metric' ? 'Weight (kg)' : 'Weight (lb)';
}

function saveButtonTitle(pending: boolean, step: number, language: Language) {
  const t = getTranslation(language);
  if (pending) return t('profile.saving');
  if (step === 3) return t('profile.save');
  return t('profile.continue');
}

function updateMeasurementsForUnit(
  nextUnit: 'metric' | 'imperial',
  currentUnit: ProfileFormValues['measurement_system'],
  account: Account,
  form: ProfileFormApi,
) {
  if (!currentUnit && account.profile.weight_kg !== null) {
    form.setValue('weight', displayWeight(account.profile.weight_kg, nextUnit));
  }
  if (!currentUnit || currentUnit === nextUnit) return;

  const values = form.getValues();
  if (/^\d+(?:\.\d{1,2})?$/.test(values.weight)) {
    form.setValue(
      'weight',
      displayWeight(savedWeight(values.weight, currentUnit, account.profile.weight_kg), nextUnit),
    );
  }
  const heightValid =
    currentUnit === 'metric'
      ? /^\d+(?:\.\d{1,2})?$/.test(values.height_cm)
      : /^\d+$/.test(values.height_ft) && /^\d+(?:\.\d{1,2})?$/.test(values.height_in);
  if (!heightValid) return;

  const height = displayHeight(savedHeight(values, currentUnit, account.profile.height_cm));
  form.setValue('height_cm', height.height_cm);
  form.setValue('height_ft', height.height_ft);
  form.setValue('height_in', height.height_in);
}

function LanguageFields({ form, disabled }: Readonly<{ form: ProfileFormApi; disabled: boolean }>) {
  const p = usePalette();
  const t = useTranslation();
  const setPreview = useLanguagePreview();
  return (
    <Controller
      control={form.control}
      name="language"
      render={({ field: { value, onChange } }) => (
        <View style={wizard.fieldGroup}>
          <Text style={[textStyles.label, { color: p.ink }]}>Language / Idioma</Text>
          <AnchoredPicker
            compact
            icon="globe-outline"
            selection={value}
            options={languageOptions}
            labelPrefix={t('profile.label')}
            fallbackLabel={t('accountsUi.select')}
            closeLabel={t('accountsUi.cancel')}
            disabled={disabled}
            onSelect={(code) => {
              onChange(code);
              setPreview(code);
            }}
          />
        </View>
      )}
    />
  );
}

function UnitsAndSexRow({
  account,
  disabled,
  errors,
  form,
}: Readonly<{
  account: Account;
  disabled: boolean;
  errors: FieldErrors<ProfileFormValues>;
  form: ProfileFormApi;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const t = getTranslation(language);

  const unitOptions: readonly PickerOption<'metric' | 'imperial' | null>[] = [
    {
      value: 'metric',
      label: t('accountsUi.metric'),
      detail: es ? 'kg y cm' : 'kg and cm',
    },
    {
      value: 'imperial',
      label: 'Imperial',
      detail: es ? 'lb, pies y pulgadas' : 'lb, ft and in',
    },
  ];
  const sexOptions: readonly PickerOption<'male' | 'female' | null>[] = [
    { value: 'male', label: t('accountsUi.male') },
    { value: 'female', label: t('accountsUi.female') },
  ];

  return (
    <View style={wizard.twoColRow}>
      <View style={wizard.twoColItem}>
        <Text numberOfLines={1} style={[textStyles.label, { color: p.ink }]}>
          {t('accountsUi.measurement_system')}
        </Text>
        <Controller
          control={form.control}
          name="measurement_system"
          render={({ field: { value, onChange } }) => (
            <AnchoredPicker
              compact
              selection={value}
              options={unitOptions}
              labelPrefix={t('accountsUi.measurement_system')}
              fallbackLabel={t('accountsUi.select')}
              closeLabel={t('accountsUi.cancel')}
              disabled={disabled}
              onSelect={(nextUnit) => {
                if (!nextUnit) return;
                updateMeasurementsForUnit(nextUnit, value, account, form);
                onChange(nextUnit);
              }}
            />
          )}
        />
        {errors.measurement_system?.message ? (
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {localError(errors.measurement_system.message, es)}
          </Text>
        ) : null}
      </View>

      <View style={wizard.twoColItem}>
        <Text numberOfLines={1} style={[textStyles.label, { color: p.ink }]}>
          {t('accountsUi.sex')}
        </Text>
        <Controller
          control={form.control}
          name="sex"
          render={({ field: { value, onChange } }) => (
            <AnchoredPicker
              compact
              selection={value}
              options={sexOptions}
              labelPrefix={t('accountsUi.sex')}
              fallbackLabel={t('accountsUi.select')}
              closeLabel={t('accountsUi.cancel')}
              disabled={disabled}
              onSelect={(nextSex) => {
                if (nextSex) onChange(nextSex);
              }}
            />
          )}
        />
        {errors.sex?.message ? (
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {localError(errors.sex.message, es)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

type ProfileFieldsProps = Readonly<{
  disabled: boolean;
  errors: FieldErrors<ProfileFormValues>;
  form: ProfileFormApi;
  step: number;
  unit: ProfileFormValues['measurement_system'];
  compact?: boolean;
  group?: 'ageWeight' | 'height';
}>;

function ProfileFields({
  disabled,
  errors,
  form,
  step,
  unit,
  compact = false,
  group,
}: ProfileFieldsProps) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  return fields
    .filter(([name]) => shouldShowField(name, step, unit))
    .filter(
      ([name]) =>
        !group ||
        (group === 'ageWeight' ? name === 'age' || name === 'weight' : name.startsWith('height_')),
    )
    .map(([name, label]) => (
      <View key={name} style={[wizard.fieldGroup, compact && wizard.twoColItem]}>
        <Text numberOfLines={1} style={[textStyles.label, { color: p.ink }]}>
          {es
            ? (
                {
                  display_name: 'Nombre',
                  age: 'Edad (años)',
                  height_cm: 'Altura (cm)',
                  height_ft: 'Altura (pies)',
                  height_in: 'Altura (pulgadas)',
                  weight: unit === 'imperial' ? 'Peso (lb)' : 'Peso (kg)',
                } as const
              )[name]
            : displayFieldLabel(name, label, unit)}
        </Text>
        <Controller
          control={form.control}
          name={name}
          render={({ field: { value, onChange, onBlur } }) => (
            <TextField
              accessibilityLabel={
                es
                  ? (
                      {
                        display_name: 'Nombre',
                        age: 'Edad (años)',
                        height_cm: 'Altura (cm)',
                        height_ft: 'Altura (pies)',
                        height_in: 'Altura (pulgadas)',
                        weight: 'Peso',
                      } as const
                    )[name]
                  : label
              }
              value={value}
              onChangeText={onChange}
              onBlur={() => {
                if (
                  name !== 'display_name' &&
                  name !== 'age' &&
                  name !== 'height_ft' &&
                  /^\d+(?:\.\d{1,2})?$/.test(value)
                ) {
                  onChange(Number(value).toFixed(2));
                }
                onBlur();
              }}
              editable={!disabled}
              autoCapitalize={name === 'display_name' ? 'words' : 'none'}
              autoCorrect={false}
              keyboardType={name === 'display_name' ? 'default' : 'decimal-pad'}
              invalid={Boolean(errors[name])}
              inputStyle={textStyles.body}
            />
          )}
        />
        {errors[name] ? (
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {localError(errors[name]?.message, es)}
          </Text>
        ) : null}
      </View>
    ));
}

function NumericProfileRows({
  disabled,
  errors,
  form,
  unit,
}: Readonly<{
  disabled: boolean;
  errors: FieldErrors<ProfileFormValues>;
  form: ProfileFormApi;
  unit: ProfileFormValues['measurement_system'];
}>) {
  return (
    <>
      <View style={wizard.twoColRow}>
        <ProfileFields
          compact
          group="ageWeight"
          disabled={disabled}
          errors={errors}
          form={form}
          step={1}
          unit={unit}
        />
        {!unit ? <View style={wizard.twoColItem} /> : null}
      </View>
      {unit ? (
        <View style={wizard.twoColRow}>
          <ProfileFields
            compact
            group="height"
            disabled={disabled}
            errors={errors}
            form={form}
            step={1}
            unit={unit}
          />
          {unit === 'metric' ? <View style={wizard.twoColItem} /> : null}
        </View>
      ) : null}
    </>
  );
}

function accountForPictureDraft(account: Account, draft: ProfilePictureDraft) {
  if (draft.kind !== 'remove') return account;
  return { ...account, profile: { ...account.profile, picture_url: null } };
}

type ActivityOption = Readonly<{
  value: 'sedentary' | 'light' | 'moderate' | 'high' | 'very_high';
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  labelEs: string;
  description: string;
  descriptionEs: string;
}>;

export const activityOptions: readonly ActivityOption[] = [
  {
    value: 'sedentary',
    icon: 'desktop-outline',
    label: 'Sedentary',
    labelEs: 'Sedentario',
    descriptionEs:
      'Poco movimiento o trabajo de oficina, sin entrenamiento de fuerza ni cardio semanal.',
    description: 'Little movement or office work, no strength training and no weekly cardio.',
  },
  {
    value: 'light',
    icon: 'walk-outline',
    label: 'Light',
    labelEs: 'Ligero',
    descriptionEs: '1–3 sesiones de fuerza por semana, trabajo de oficina y sin cardio.',
    description: '1–3 strength sessions per week, office work and no cardio.',
  },
  {
    value: 'moderate',
    icon: 'fitness-outline',
    label: 'Moderate',
    labelEs: 'Moderado',
    descriptionEs:
      '3–5 sesiones de fuerza por semana, trabajo de oficina y una sesión de cardio o caminatas diarias.',
    description:
      '3–5 strength sessions per week, office work, plus one cardio session or daily walking.',
  },
  {
    value: 'high',
    icon: 'barbell-outline',
    label: 'High',
    labelEs: 'Alto',
    descriptionEs:
      '5 o más sesiones de fuerza por semana, trabajo de pie o más de 2 sesiones de cardio.',
    description:
      '5+ strength sessions per week, plus standing work or more than 2 cardio sessions per week.',
  },
  {
    value: 'very_high',
    icon: 'flame-outline',
    label: 'Very high',
    labelEs: 'Muy alto',
    descriptionEs:
      '5 o más sesiones de fuerza por semana, actividad física intensa, trabajo físico y más de 3 sesiones de cardio.',
    description:
      '5+ strength sessions per week, intense physical activity and physical work, plus more than 3 cardio sessions per week.',
  },
];

export function ActivityFields({
  form,
  disabled,
  error,
}: Readonly<{
  form: ProfileFormApi;
  disabled: boolean;
  error?: string;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  return (
    <Controller
      control={form.control}
      name="activity_level"
      render={({ field: { value, onChange } }) => (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={getTranslation(language)('accountsUi.usual_activity')}
          style={{ gap: spacing['space-2'] }}
        >
          {activityOptions.map((option) => (
            <SelectableOption
              key={option.value}
              compact
              icon={option.icon}
              title={es ? option.labelEs : option.label}
              description={es ? option.descriptionEs : option.description}
              selected={value === option.value}
              disabled={disabled}
              onPress={() => onChange(option.value)}
            />
          ))}
          {error ? (
            <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
              {localError(error, es)}
            </Text>
          ) : null}
        </View>
      )}
    />
  );
}

function profileReviewRows(form: ProfileFormApi, unit: 'metric' | 'imperial', language: Language) {
  const es = language === 'es';
  const t = getTranslation(language);
  const values = form.getValues();
  const height =
    unit === 'imperial'
      ? `${values.height_ft} ft ${Number(values.height_in).toFixed(2)} in`
      : `${Number(values.height_cm).toFixed(2)} cm`;
  const weightUnit = unit === 'imperial' ? 'lb' : 'kg';
  const sexLabels = es ? { male: 'Hombre', female: 'Mujer' } : { male: 'Male', female: 'Female' };
  const sex = values.sex ? (sexLabels[values.sex] ?? '—') : '—';
  return [
    [t('accountsUi.name'), values.display_name],
    [t('accountsUi.age'), `${values.age} ${t('accountsUi.years')}`],
    [
      t('accountsUi.activity'),
      (() => {
        const option = activityOptions.find((item) => item.value === values.activity_level);
        const label = es ? option?.labelEs : option?.label;
        return label ?? '—';
      })(),
    ],
    [t('accountsUi.sex'), sex],
    [t('accountsUi.system'), unit === 'metric' ? t('accountsUi.metric') : 'Imperial'],
    [t('accountsUi.height'), height],
    [t('accountsUi.weight'), `${Number(values.weight).toFixed(2)} ${weightUnit}`],
  ];
}

type ProfileReviewProps = Readonly<{
  account: Account;
  draft: ProfilePictureDraft;
  form: ProfileFormApi;
  unit: 'metric' | 'imperial';
}>;

function ProfileReview({ account, draft, form, unit }: ProfileReviewProps) {
  const p = usePalette();
  const language = useLanguage();
  const preview = draft.kind === 'select' ? draft.asset.uri : undefined;
  const rows = profileReviewRows(form, unit, language);
  return (
    <View style={{ gap: spacing['space-3'] }}>
      <View style={{ alignItems: 'center' }}>
        <ProfileAvatar account={accountForPictureDraft(account, draft)} preview={preview} />
      </View>
      <View>
        {rows.map(([label, value], index) => (
          <View
            key={label}
            style={[
              wizard.reviewRow,
              index < rows.length - 1 && { borderBottomWidth: 1, borderBottomColor: p.line },
            ]}
          >
            <Text style={[textStyles.body, { color: p['ink-muted'] }]}>{label}</Text>
            <Text style={[textStyles.label, { color: p.ink, flexShrink: 1, textAlign: 'right' }]}>
              {value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function fieldsForStep(step: number): string[] {
  if (step === 0) return ['display_name'];
  if (step === 2) return ['activity_level'];
  return ['age', 'sex', 'measurement_system', 'weight', 'height_cm', 'height_ft', 'height_in'];
}

export function ProfileEditor({
  account,
  onSaved,
  onCancel,
  active = true,
  mode = 'onboarding',
}: ProfileEditorProps) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const setPreview = useLanguagePreview();
  useEffect(() => () => setPreview(null), [setPreview]);
  const es = language === 'es';
  const defaults = profileDefaults(account);
  const form = useForm<ProfileFormValues>({ defaultValues: defaults });
  const {
    handleSubmit,
    setError,
    clearErrors,
    getValues,
    formState: { errors },
  } = form;
  const unit = useWatch({ control: form.control, name: 'measurement_system' });
  const [pending, setPending] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<ProfilePictureDraft>({ kind: 'keep' });
  const appliedPhoto = useRef<ProfilePictureDraft | undefined>(undefined);
  const [photoAccount, setPhotoAccount] = useState(account);
  const [step, setStep] = useState(0);
  const steps = es
    ? ['Sobre ti', 'Información personal', 'Actividad habitual', 'Confirmación']
    : ['About you', 'Personal information', 'Usual activity', 'Confirmation'];
  const stepDescriptions = es
    ? [
        'Empieza con tu nombre y una foto de perfil opcional.',
        'Añade tu edad, elige el sistema de medidas e introduce tus medidas.',
        'Elige la opción que mejor describa tu semana habitual. La usaremos para estimar tus calorías diarias.',
        'Revisa tus datos antes de guardar.',
      ]
    : [
        'Start with your name and an optional profile picture.',
        'Add your age, choose your measurement system and enter your measurements.',
        'Choose the option that best describes your usual week. We’ll use it to estimate your daily calorie needs.',
        'Take a moment to check your details before saving.',
      ];
  const disabled = pending || photoBusy;

  function back() {
    if (disabled) return;
    if (mode === 'onboarding' && step > 0) setStep((value) => value - 1);
    else onCancel?.();
  }

  useHardwareBack(
    () => {
      back();
      return true;
    },
    active && (step > 0 || Boolean(onCancel)),
  );

  function advance() {
    clearErrors();
    const issues = currentStepIssues(getValues(), fieldsForStep(step));
    issues.forEach((issue) =>
      setError(issue.path[0] as keyof ProfileFormValues, { message: issue.message }),
    );
    if (!issues.length) setStep((value) => value + 1);
  }

  const [failure, setFailure] = useState(false);
  const busy = useRef(false);

  async function save() {
    await handleSubmit(async (raw) => {
      if (busy.current) return;
      clearErrors();
      const value = submittedProfileValues(raw, setError, mode);
      if (!value?.measurement_system) return;
      busy.current = true;
      setPending(true);
      setFailure(false);
      try {
        await applyPictureDraft(photoDraft, appliedPhoto, setPhotoAccount);
        const result = await updateProfile(apiClient, {
          language: value.language,
          display_name: value.display_name,
          age: Number(value.age),
          height_cm: savedHeight(value, value.measurement_system, account.profile.height_cm),
          weight_kg: savedWeight(value.weight, value.measurement_system, account.profile.weight_kg),
          measurement_system: value.measurement_system,
          sex: value.sex,
          ...(mode === 'onboarding' ? { activity_level: value.activity_level } : {}),
        });
        onSaved(result);
      } catch {
        setFailure(true);
      } finally {
        busy.current = false;
        setPending(false);
      }
    })();
  }

  if (mode === 'edit')
    return (
      <ProfileEditForm
        account={account}
        photoAccount={photoAccount}
        photoDraft={photoDraft}
        setPhotoDraft={setPhotoDraft}
        pending={pending}
        setPhotoBusy={setPhotoBusy}
        disabled={disabled}
        errors={errors}
        form={form}
        unit={unit}
        failure={failure}
        onBack={onCancel ? back : undefined}
        onSave={() => void save()}
      />
    );

  return (
    <SafeAreaView
      style={[s.screen, { backgroundColor: p['surface-100'] }]}
      edges={onCancel ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
    >
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ProfileWizardHeader
          step={step}
          steps={steps}
          disabled={disabled}
          onCancel={onCancel}
          onBack={back}
        />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <View style={{ gap: spacing['space-1'] }}>
            <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
              {steps[step]}
            </Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {stepDescriptions[step]}
            </Text>
          </View>

          <View style={step === 0 ? undefined : { display: 'none' }}>
            <SurfaceCard>
              <ProfilePictureEditor
                account={photoAccount}
                draft={photoDraft}
                onDraftChange={setPhotoDraft}
                disabled={pending}
                onBusy={setPhotoBusy}
              />
              {step === 0 ? (
                <>
                  <LanguageFields form={form} disabled={disabled} />
                  <ProfileFields
                    disabled={disabled}
                    errors={errors}
                    form={form}
                    step={0}
                    unit={unit}
                  />
                </>
              ) : null}
            </SurfaceCard>
          </View>

          {step === 1 ? (
            <SurfaceCard>
              <UnitsAndSexRow account={account} disabled={disabled} errors={errors} form={form} />
              <NumericProfileRows disabled={disabled} errors={errors} form={form} unit={unit} />
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                {t('accountsUi.metric_uses_kg_and_cm_imperial_uses_lb_feet_and_inches_switc')}
              </Text>
            </SurfaceCard>
          ) : null}

          {step === 2 ? (
            <ActivityFields
              form={form}
              disabled={disabled}
              error={errors.activity_level?.message}
            />
          ) : null}

          {step === 3 ? (
            <SurfaceCard>
              <ProfileReview
                account={photoAccount}
                draft={photoDraft}
                form={form}
                unit={unit ?? 'metric'}
              />
            </SurfaceCard>
          ) : null}
        </ScrollView>

        <View style={[s.footer, { backgroundColor: p['surface-100'], borderTopColor: p.line }]}>
          {failure ? (
            <Text
              accessibilityRole="alert"
              style={[
                textStyles['body-sm'],
                { color: p.danger, width: '100%', maxWidth: 640, alignSelf: 'center' },
              ]}
            >
              {t('accountsUi.could_not_save_your_profile')}
            </Text>
          ) : null}
          <View style={s.footerRow}>
            {step > 0 ? (
              <AppAction
                label={es ? 'Anterior' : 'Previous'}
                variant="neutral"
                fill
                disabled={disabled}
                onPress={back}
              />
            ) : onCancel ? (
              <AppAction
                label={t('accountsUi.cancel')}
                variant="neutral"
                fill
                disabled={disabled}
                onPress={onCancel}
              />
            ) : null}
            <AppAction
              label={saveButtonTitle(pending, step, language)}
              variant="primary"
              fill
              disabled={disabled}
              onPress={() => {
                if (step === 3) void save();
                else advance();
              }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ProfileEditForm({
  account,
  photoAccount,
  photoDraft,
  setPhotoDraft,
  pending,
  setPhotoBusy,
  disabled,
  errors,
  form,
  unit,
  failure,
  onBack,
  onSave,
}: Readonly<{
  account: Account;
  photoAccount: Account;
  photoDraft: ProfilePictureDraft;
  setPhotoDraft: (draft: ProfilePictureDraft) => void;
  pending: boolean;
  setPhotoBusy: (busy: boolean) => void;
  disabled: boolean;
  errors: FieldErrors<ProfileFormValues>;
  form: ProfileFormApi;
  unit: ProfileFormValues['measurement_system'];
  failure: boolean;
  onBack?: () => void;
  onSave: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[s.screen, { backgroundColor: p['surface-100'] }]}
    >
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <PageHeader
          sticky
          title={t('accountsUi.edit_profile')}
          onBack={onBack}
          backLabel={onBack ? t('accountsUi.back_to_profile') : undefined}
          navigationLabel={onBack ? t('accountsUi.profile') : undefined}
          disabled={disabled}
          actions={
            <AppAction
              variant="primary"
              compact
              label={pending ? t('accountsUi.saving') : t('accountsUi.save')}
              accessibilityLabel={t('accountsUi.save_profile')}
              disabled={disabled}
              onPress={onSave}
            />
          }
        />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <SurfaceCard>
            <ProfilePictureEditor
              compact
              account={photoAccount}
              draft={photoDraft}
              onDraftChange={setPhotoDraft}
              disabled={pending}
              onBusy={setPhotoBusy}
            />
            <LanguageFields form={form} disabled={disabled} />
            <ProfileFields disabled={disabled} errors={errors} form={form} step={0} unit={unit} />
          </SurfaceCard>
          <SurfaceCard>
            <UnitsAndSexRow account={account} disabled={disabled} errors={errors} form={form} />
            <NumericProfileRows disabled={disabled} errors={errors} form={form} unit={unit} />
          </SurfaceCard>
          {failure ? (
            <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
              {t('accountsUi.could_not_save_your_profile')}
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ProfileWizardHeader({
  step,
  steps,
  disabled,
  onCancel,
  onBack,
}: Readonly<{
  step: number;
  steps: readonly string[];
  disabled: boolean;
  onCancel?: () => void;
  onBack: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const canGoBack = step > 0 || Boolean(onCancel);
  const backLabel = step > 0 ? t('accountsUi.back') : t('accountsUi.back_to_profile');
  const navigationLabel = step > 0 ? t('accountsUi.back') : t('accountsUi.profile');
  return (
    <PageHeader
      sticky
      title={onCancel ? t('accountsUi.edit_profile') : t('accountsUi.your_profile')}
      onBack={canGoBack ? onBack : undefined}
      backLabel={canGoBack ? backLabel : undefined}
      navigationLabel={canGoBack ? navigationLabel : undefined}
      disabled={disabled}
      meta={
        <View style={wizard.progressWrap}>
          <Text
            accessibilityLiveRegion="polite"
            style={[textStyles['body-sm'], { color: p['ink-muted'] }]}
          >
            {t('accountsUi.step')} {step + 1} {t('accountsUi.of')} 4 · {steps[step]}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={t('accountsUi.profile_setup_progress')}
            accessibilityValue={{ min: 1, max: 4, now: step + 1 }}
            style={wizard.progress}
          >
            {steps.map((label, index) => (
              <View
                key={label}
                style={[
                  wizard.segment,
                  { backgroundColor: index <= step ? p.brand : p['surface-300'] },
                ]}
              />
            ))}
          </View>
        </View>
      }
    />
  );
}

const wizard = StyleSheet.create({
  progressWrap: {
    gap: spacing['space-2'],
    marginTop: spacing['space-2'],
  },
  progress: {
    flexDirection: 'row',
    gap: spacing['space-2'],
  },
  segment: {
    flex: 1,
    height: spacing['space-1'],
    borderRadius: radii['radius-pill'],
  },
  fieldGroup: {
    gap: spacing['space-2'],
  },
  twoColRow: {
    flexDirection: 'row',
    gap: spacing['space-3'],
    alignItems: 'flex-start',
  },
  twoColItem: {
    flex: 1,
    minWidth: 0,
    gap: spacing['space-2'],
  },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing['space-4'],
    paddingVertical: spacing['space-3'],
  },
});
