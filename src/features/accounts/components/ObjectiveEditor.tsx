import { getTranslation } from '@/i18n/catalog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { SelectableOption } from '@/components/SelectableOption';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useLanguage } from '@/i18n/Language';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { getAccount, getObjective, setObjective } from '../api';
import type { Account, Objective } from '../schemas';
import { GoalPreview } from './GoalPreview';
import { setupStyles as s } from './SetupUI';

export const objectiveOptions: {
  value: Objective;
  label: string;
  description: string;
  labelEs: string;
  descriptionEs: string;
}[] = [
  {
    value: 'build_muscle',
    label: 'Build muscle',
    labelEs: 'Ganar músculo',
    descriptionEs: 'Favorece el crecimiento muscular y la fuerza.',
    description: 'Support muscle growth and strength.',
  },
  {
    value: 'lose_fat',
    label: 'Lose fat',
    labelEs: 'Perder grasa',
    descriptionEs: 'Céntrate en reducir la grasa corporal.',
    description: 'Focus on reducing body fat.',
  },
  {
    value: 'gain_weight',
    label: 'Gain weight',
    labelEs: 'Ganar peso',
    descriptionEs: 'Trabaja para aumentar tu peso corporal.',
    description: 'Work towards gaining body weight.',
  },
  {
    value: 'maintain_weight',
    label: 'Maintain weight',
    labelEs: 'Mantener peso',
    descriptionEs: 'Mantén tu peso estable.',
    description: 'Keep your weight steady.',
  },
];

type ObjectiveEditorProps = Readonly<{
  accountId: number;
  onSaved: (account: Account) => void;
  onCancel?: () => void;
  active?: boolean;
}>;

export function ObjectiveEditor({
  accountId,
  onSaved,
  onCancel,
  active = true,
}: ObjectiveEditorProps) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const t = getTranslation(language);
  const cache = useQueryClient();
  const [selected, setSelected] = useState<Objective | null>(null);
  const busy = useRef(false);
  const query = useQuery({
    queryKey: ['accounts', accountId, 'objective'],
    queryFn: ({ signal }) => getObjective(signal),
  });
  const choice = selected ?? query.data?.objective ?? null;
  const mutation = useMutation({
    mutationFn: async (objective: Objective) => {
      const result = await setObjective(objective);
      cache.setQueryData(['accounts', accountId, 'objective'], result);
      // Completion is server-derived; a failed refresh retains the selection for retry.
      return getAccount();
    },
    onSuccess: (account) => onSaved(account),
  });

  useHardwareBack(
    () => {
      if (!mutation.isPending) onCancel?.();
      return true;
    },
    active && Boolean(onCancel),
  );

  async function save() {
    if (busy.current || !choice) return;
    busy.current = true;
    try {
      await mutation.mutateAsync(choice);
    } catch {
      /* Visible error below. */
    } finally {
      busy.current = false;
    }
  }

  const current = objectiveOptions.find((option) => option.value === choice);
  function swipe(direction: 1 | -1) {
    if (mutation.isPending) return;
    const index = current ? objectiveOptions.indexOf(current) : direction === 1 ? -1 : 0;
    setSelected(
      objectiveOptions[(index + direction + objectiveOptions.length) % objectiveOptions.length]
        .value,
    );
  }

  function renderObjectiveChoices() {
    if (query.isPending)
      return (
        <ActivityIndicator accessibilityLabel={t('accountsUi.loading_objective')} color={p.brand} />
      );
    if (query.isError)
      return (
        <View style={{ gap: spacing['space-3'] }}>
          <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
            {t('accountsUi.could_not_load_your_objective')}
          </Text>
          <AppAction
            label={t('accountsUi.retry')}
            variant="neutral"
            onPress={() => {
              void query.refetch();
            }}
          />
        </View>
      );
    return (
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('accountsUi.objective')}
        style={{ gap: spacing['space-2'] }}
      >
        {objectiveOptions.map((option) => (
          <SelectableOption
            key={option.value}
            title={es ? option.labelEs : option.label}
            selected={choice === option.value}
            disabled={mutation.isPending}
            onPress={() => setSelected(option.value)}
          />
        ))}
      </View>
    );
  }

  return (
    <SafeAreaView
      edges={onCancel ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
      style={[s.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader sticky title={t('accountsUi.what_s_your_goal')} disabled={mutation.isPending} />
      <ScrollView contentContainerStyle={[s.content, { gap: spacing['space-4'] }]}>
        {!query.isPending && !query.isError ? (
          <GoalPreview
            value={choice}
            onSwipe={swipe}
            title={
              current
                ? es
                  ? current.labelEs
                  : current.label
                : es
                  ? 'Elige tu rumbo'
                  : 'Find your focus'
            }
            description={
              current
                ? es
                  ? current.descriptionEs
                  : current.description
                : es
                  ? 'Toca una opción o desliza para explorar.'
                  : 'Tap an option or swipe to explore.'
            }
          />
        ) : null}
        {renderObjectiveChoices()}
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {es
            ? 'Puedes cambiar tu objetivo cuando quieras y definir tu plan nutricional más adelante.'
            : 'You can change your goal anytime and set nutrition targets later.'}
        </Text>
      </ScrollView>
      <View style={[s.footer, { backgroundColor: p['surface-100'], borderTopColor: p.line }]}>
        {mutation.isError ? (
          <Text
            accessibilityRole="alert"
            style={[
              textStyles['body-sm'],
              { color: p.danger, width: '100%', maxWidth: 640, alignSelf: 'center' },
            ]}
          >
            {t('accountsUi.could_not_finish_saving_your_objective_your_selection_is_kep')}
          </Text>
        ) : null}
        <View style={s.footerRow}>
          {onCancel ? (
            <AppAction
              label={es ? 'Configurar más tarde' : 'Set up later'}
              variant="neutral"
              fill
              disabled={mutation.isPending}
              onPress={onCancel}
            />
          ) : null}
          <AppAction
            label={mutation.isPending ? t('accountsUi.saving') : t('accountsUi.save_objective')}
            variant="primary"
            fill
            disabled={!choice || query.isPending || query.isError || mutation.isPending}
            onPress={() => {
              void save();
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
