import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { SegmentedControl } from '@/components/SegmentedControl';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { catalogueLabel } from '../catalogueLabels';
import { Failure, Loading, ui } from './ui';

export type ActivityFilter = 'all' | 'gym' | 'cardio';
const ACTIVITY_LABELS = {
  en: { all: 'All', gym: 'Gym', cardio: 'Cardio' },
  es: { all: 'Todas', gym: 'Gimnasio', cardio: 'Cardio' },
} as const;

export function BodyPartFilter({
  selected,
  activityType,
  bookmarkedOnly = false,
  options,
  pending,
  error,
  retry,
  onApply,
  onClose,
}: Readonly<{
  selected: string[];
  activityType: ActivityFilter;
  bookmarkedOnly?: boolean;
  options: string[];
  pending: boolean;
  error: Error | null;
  retry: () => void;
  onApply: (parts: string[], activity: ActivityFilter, bookmarkedOnly: boolean) => void;
  onClose: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const [activity, setActivity] = useState(activityType);
  const [savedOnly, setSavedOnly] = useState(bookmarkedOnly);
  const [draft, setDraft] = useState(selected);
  const selectionSummary = draft.length
    ? t('dynamicMessages.selected_ab1f2e', { value1: draft.length })
    : t('training.allBodyParts_46db89');
  const available = [...new Set([...selected, ...options])].sort((a, b) =>
    catalogueLabel(a, language).localeCompare(catalogueLabel(b, language), language),
  );
  return (
    <AppDialog
      title={t('training.filters_31c8f6')}
      closeLabel={t('training.closeBodyPartFilters_65c708')}
      maxWidth={480}
      onClose={onClose}
    >
      <View style={{ gap: spacing['space-2'] }}>
        <Text style={[textStyles.label, { color: p.ink }]}>{t('training.activity_9b1999')}</Text>
        <SegmentedControl
          accessibilityLabel={t('training.activity_9b1999')}
          value={activity}
          onChange={setActivity}
          options={[
            { value: 'all', label: ACTIVITY_LABELS[language].all },
            { value: 'gym', label: ACTIVITY_LABELS[language].gym },
            { value: 'cardio', label: ACTIVITY_LABELS[language].cardio },
          ]}
        />
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={t('training.savedExercisesOnly')}
        accessibilityState={{ checked: savedOnly }}
        aria-checked={savedOnly}
        onPress={() => setSavedOnly((previous) => !previous)}
        style={({ pressed }) => [
          ui.row,
          {
            minHeight: sizes['control-height'],
            padding: spacing['space-3'],
            borderRadius: radii['radius-md'],
            backgroundColor: savedOnly ? p['brand-soft'] : p['surface-300'],
            borderWidth: 1,
            borderColor: savedOnly ? p.brand : p['line-strong'],
            opacity: pressed ? 0.55 : 1,
          },
        ]}
      >
        <Ionicons
          name={savedOnly ? 'bookmark' : 'bookmark-outline'}
          size={20}
          color={savedOnly ? p['brand-ink'] : p['ink-muted']}
        />
        <Text style={[textStyles.body, { color: savedOnly ? p['brand-ink'] : p.ink, flex: 1 }]}>
          {t('training.savedExercisesOnly')}
        </Text>
        <Ionicons
          name={savedOnly ? 'checkbox' : 'square-outline'}
          size={24}
          color={savedOnly ? p['brand-ink'] : p['ink-muted']}
        />
      </Pressable>
      {activity !== 'cardio' ? (
        <>
          <Text style={[textStyles.label, { color: p.ink }]}>{t('training.bodyParts_aa2a01')}</Text>
          <ScrollView
            style={{ flexShrink: 1, maxHeight: 280 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: spacing['space-1'] }}
          >
            {pending ? <Loading /> : null}
            {error ? <Failure error={error} retry={retry} /> : null}
            {available.map((part) => {
              const checked = draft.includes(part);
              const label = catalogueLabel(part, language);
              return (
                <Pressable
                  key={part}
                  accessibilityRole="checkbox"
                  accessibilityLabel={label}
                  accessibilityState={{ checked }}
                  aria-checked={checked}
                  onPress={() =>
                    setDraft((previous) =>
                      checked ? previous.filter((value) => value !== part) : [...previous, part],
                    )
                  }
                  style={({ pressed }) => [
                    ui.row,
                    {
                      minHeight: sizes['control-height'],
                      padding: spacing['space-3'],
                      borderRadius: radii['radius-md'],
                      backgroundColor: checked ? p['brand-soft'] : 'transparent',
                      opacity: pressed ? 0.55 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[textStyles.body, { color: checked ? p['brand-ink'] : p.ink, flex: 1 }]}
                  >
                    {label.charAt(0).toUpperCase() + label.slice(1)}
                  </Text>
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={checked ? p['brand-ink'] : p['ink-muted']}
                  />
                </Pressable>
              );
            })}
            {!pending && !error && available.length === 0 ? (
              <Text style={{ color: p['ink-muted'] }}>
                {t('training.noBodyPartsAvailable_b6d395')}
              </Text>
            ) : null}
          </ScrollView>
          <View style={[ui.row, { justifyContent: 'space-between' }]}>
            <Text
              accessibilityLiveRegion="polite"
              style={[textStyles['body-sm'], { color: p['ink-muted'], flex: 1 }]}
            >
              {selectionSummary}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('training.clearDraftBodyPartFilters_ffd524')}
              accessibilityState={{ disabled: draft.length === 0 }}
              disabled={draft.length === 0}
              onPress={() => setDraft([])}
              style={({ pressed }) => ({
                minHeight: sizes['tap-min'],
                paddingHorizontal: spacing['space-2'],
                justifyContent: 'center',
                opacity: pressed || !draft.length ? 0.55 : 1,
              })}
            >
              <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
                {t('training.clear_fb96ea')}
              </Text>
            </Pressable>
          </View>
        </>
      ) : null}
      <View style={ui.row}>
        <AppAction fill compact label={t('training.cancel_a25d0b')} onPress={onClose} />
        <AppAction
          fill
          compact
          variant="primary"
          label={t('training.save_5bd05a')}
          accessibilityLabel={t('training.saveFilters_3c178d')}
          onPress={() =>
            onApply(
              activity === 'cardio' ? [] : [...draft].sort((a, b) => a.localeCompare(b)),
              activity,
              savedOnly,
            )
          }
        />
      </View>
    </AppDialog>
  );
}
