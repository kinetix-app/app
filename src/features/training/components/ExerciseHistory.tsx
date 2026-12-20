import { getTranslation } from '@/i18n/catalog';
import React from 'react';
import { useLanguage } from '@/i18n/Language';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { SurfaceCard } from '@/components/SurfaceCard';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { formatCardioDuration } from '../cardio';
import { trainingApi } from '../api';
import type { ExerciseHistoryItem } from '../schemas';
import { Failure, Loading, ui } from './ui';

export function ExerciseHistory({
  accountId,
  exerciseId,
  onOpenWorkout,
}: Readonly<{
  accountId: number;
  exerciseId: number;
  onOpenWorkout: (id: number) => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const history = useInfiniteQuery({
    queryKey: ['training', accountId, 'exercise-history', exerciseId, 'kg'],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => trainingApi.exerciseHistory(exerciseId, pageParam, signal),
    getNextPageParam: (page) =>
      page.items.length === page.limit ? page.offset + page.limit : undefined,
  });
  if (history.isPending) return <Loading />;
  if (history.isError && !history.data)
    return <Failure error={history.error} retry={() => void history.refetch()} />;
  const items = history.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <View style={ui.gap}>
      {items.length === 0 ? (
        <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
          {getTranslation(language)('training.noPreviousSessionsForThisExercise_652a75')}
        </Text>
      ) : null}
      {items.map((item) => (
        <HistoryCard key={item.session_id} item={item} onOpenWorkout={onOpenWorkout} />
      ))}
      {history.isFetchNextPageError ? (
        <Failure error={history.error} retry={() => void history.fetchNextPage()} />
      ) : null}
      {history.isFetchingNextPage ? <Loading /> : null}
      {history.hasNextPage && !history.isFetchingNextPage && !history.isFetchNextPageError ? (
        <AppAction
          variant="neutral"
          compact
          label={getTranslation(language)('training.loadMoreHistory_8923d1')}
          onPress={() => void history.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

function HistoryCard({
  item,
  onOpenWorkout,
}: Readonly<{ item: ExerciseHistoryItem; onOpenWorkout: (id: number) => void }>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const sets = keyedSets(item.sets);
  const summary = historySummary(item.sets, es);
  const dateLabel = new Date(item.ended_at).toLocaleString(es ? 'es' : undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const hasStrength = item.sets.some(
    (s) => s.reps !== null || s.weight !== null || s.weight_kg !== null,
  );
  const hasCardio = item.sets.some((s) => s.duration_seconds !== null || s.distance_km !== null);
  const { primaryHeader, secondaryHeader } = columnHeaders(hasStrength, hasCardio, es);

  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerMeta}>
          <Text style={[textStyles['title-md'], { color: p.ink }]} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={[textStyles['body-sm'], styles.tabular, { color: p['ink-muted'] }]}>
            {dateLabel}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={getTranslation(language)('dynamicMessages.viewWorkout_d0de35', {
            value1: item.session_id,
          })}
          onPress={() => onOpenWorkout(item.session_id)}
          hitSlop={8}
          style={({ pressed }) => [styles.viewLink, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
            {es ? 'Ver' : 'View'} ›
          </Text>
        </Pressable>
      </View>

      {summary ? (
        <View
          style={[
            styles.summaryBadge,
            { backgroundColor: p['surface-300'], borderColor: p.line },
          ]}
        >
          <Text style={[textStyles['label-sm'], styles.tabular, { color: p['ink-muted'] }]}>
            {summary}
          </Text>
        </View>
      ) : null}

      {sets.length > 0 ? (
        <View role="table" style={styles.table}>
          <View role="row" style={styles.tableHeader}>
            <Text
              role="columnheader"
              style={[textStyles['label-sm'], styles.colIndex, { color: p['ink-muted'] }]}
            >
              #
            </Text>
            <Text
              role="columnheader"
              style={[textStyles['label-sm'], styles.colMetric, { color: p['ink-muted'] }]}
            >
              {primaryHeader}
            </Text>
            <Text
              role="columnheader"
              style={[
                textStyles['label-sm'],
                styles.colMetric,
                styles.colRight,
                { color: p['ink-muted'] },
              ]}
            >
              {secondaryHeader}
            </Text>
          </View>
          {sets.map(({ key, primary, secondary }, index) => (
            <View
              key={key}
              role="row"
              style={[styles.tableRow, { borderTopColor: p.line }]}
            >
              <Text
                role="cell"
                style={[textStyles['body-sm'], styles.colIndex, styles.tabular, { color: p['ink-muted'] }]}
              >
                {index + 1}
              </Text>
              <Text
                role="cell"
                style={[textStyles.body, styles.colMetric, styles.tabular, { color: p.ink }]}
              >
                {primary}
              </Text>
              <Text
                role="cell"
                style={[
                  textStyles.body,
                  styles.colMetric,
                  styles.colRight,
                  styles.tabular,
                  { color: p.ink },
                ]}
              >
                {secondary}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {getTranslation(language)('training.noSetsRecorded_ab2cd2')}
        </Text>
      )}
    </SurfaceCard>
  );
}

function columnHeaders(hasStrength: boolean, hasCardio: boolean, es: boolean) {
  if (hasStrength && hasCardio) {
    return {
      primaryHeader: es ? 'Reps / Duración' : 'Reps / Duration',
      secondaryHeader: es ? 'Peso / Dist.' : 'Weight / Distance',
    };
  }
  if (hasCardio && !hasStrength) {
    return {
      primaryHeader: es ? 'Duración' : 'Duration',
      secondaryHeader: es ? 'Distancia' : 'Distance',
    };
  }
  return {
    primaryHeader: es ? 'Reps' : 'Reps',
    secondaryHeader: es ? 'Peso' : 'Weight',
  };
}

function formatSetCells(set: ExerciseHistoryItem['sets'][number]) {
  const primaryParts: string[] = [];
  if (set.reps !== null) primaryParts.push(`${set.reps} reps`);
  if (set.duration_seconds !== null) primaryParts.push(formatCardioDuration(set.duration_seconds));

  const secondaryParts: string[] = [];
  if (set.weight) secondaryParts.push(`${set.weight.value} ${set.weight.unit}`);
  else if (set.weight_kg !== null) secondaryParts.push(`${set.weight_kg} kg`);
  if (set.distance_km !== null) secondaryParts.push(`${set.distance_km} km`);

  return {
    primary: primaryParts.join(' · ') || '—',
    secondary: secondaryParts.join(' · ') || '—',
  };
}

function historySummary(sets: ExerciseHistoryItem['sets'], es: boolean): string | null {
  if (!sets.length) return null;
  const count = sets.length;
  const setsText = es
    ? `${count} ${count === 1 ? 'serie' : 'series'}`
    : `${count} ${count === 1 ? 'set' : 'sets'}`;

  let bestWeight: { value: number; display: string; reps: number | null } | null = null;
  for (const s of sets) {
    const raw = s.weight?.value ?? s.weight_kg;
    const unit = s.weight?.unit ?? 'kg';
    if (raw !== null && Number.isFinite(Number(raw))) {
      const numeric = Number(raw);
      if (
        !bestWeight ||
        numeric > bestWeight.value ||
        (numeric === bestWeight.value && (s.reps ?? 0) > (bestWeight.reps ?? 0))
      ) {
        bestWeight = { value: numeric, display: `${raw} ${unit}`, reps: s.reps };
      }
    }
  }
  if (bestWeight) {
    const topText =
      bestWeight.reps !== null ? `${bestWeight.display} × ${bestWeight.reps}` : bestWeight.display;
    return `${setsText} · ${es ? 'Mejor' : 'Top'} ${topText}`;
  }

  let bestDistance: { value: number; raw: string } | null = null;
  for (const s of sets) {
    if (s.distance_km !== null && Number.isFinite(Number(s.distance_km))) {
      const numeric = Number(s.distance_km);
      if (!bestDistance || numeric > bestDistance.value) {
        bestDistance = { value: numeric, raw: s.distance_km };
      }
    }
  }
  if (bestDistance) {
    return `${setsText} · ${es ? 'Mejor' : 'Top'} ${bestDistance.raw} km`;
  }

  return setsText;
}

function keyedSets(sets: ExerciseHistoryItem['sets']) {
  // History groups repeated exercise occurrences; set numbers are not unique,
  // and the API exposes no set IDs. Distinguish identical immutable rows by occurrence.
  const occurrences = new Map<string, number>();
  return sets.map((set) => {
    const identity = JSON.stringify(set);
    const occurrence = (occurrences.get(identity) ?? 0) + 1;
    occurrences.set(identity, occurrence);
    return { key: `${identity}:${occurrence}`, ...formatSetCells(set) };
  });
}

const styles = StyleSheet.create({
  card: { gap: spacing['space-3'] },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing['space-3'],
  },
  headerMeta: { flex: 1, minWidth: 0, gap: spacing['space-1'] },
  viewLink: {
    minHeight: sizes['tap-min'],
    justifyContent: 'center',
    paddingHorizontal: spacing['space-1'],
  },
  summaryBadge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii['radius-sm'],
    paddingHorizontal: spacing['space-2'],
    paddingVertical: spacing['space-1'],
  },
  table: { gap: 0 },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
    paddingBottom: spacing['space-2'],
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing['space-2'],
  },
  colIndex: { width: 28 },
  colMetric: { flex: 1, minWidth: 0 },
  colRight: { textAlign: 'right' },
  tabular: { fontVariant: ['tabular-nums'] },
});
