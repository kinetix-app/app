import { getTranslation } from '@/i18n/catalog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useLanguage } from '@/i18n/Language';
import { textStyles, usePalette } from '@/theme/tokens';
import { getAccount, getObjective, setObjective } from '../api';
import type { Account, Objective } from '../schemas';
import { GoalCarousel, type GoalCarouselOption } from './GoalCarousel';
import { setupStyles as s } from './SetupUI';

export const objectiveOptions: GoalCarouselOption[] = [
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

  function renderObjectiveChoices() {
    if (query.isPending)
      return (
        <ActivityIndicator accessibilityLabel={t('accountsUi.loading_objective')} color={p.brand} />
      );
    if (query.isError)
      return (
        <View style={{ gap: 12 }}>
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
      <GoalCarousel
        options={objectiveOptions}
        selected={choice}
        onSelect={setSelected}
        disabled={mutation.isPending}
      />
    );
  }

  return (
    <SafeAreaView
      edges={onCancel ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
      style={[s.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={t('accountsUi.what_s_your_goal')}
        subtitle={t('accountsUi.choose_your_objective_you_can_change_it_anytime_a_numerical_')}
        onBack={onCancel}
        backLabel={onCancel ? t('accountsUi.back_to_profile') : undefined}
        navigationLabel={onCancel ? t('accountsUi.profile') : undefined}
        disabled={mutation.isPending}
      />
      <ScrollView contentContainerStyle={s.content}>{renderObjectiveChoices()}</ScrollView>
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
              label={t('accountsUi.cancel')}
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
