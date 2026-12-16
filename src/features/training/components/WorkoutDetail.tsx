import { getTranslation } from '@/i18n/catalog';
import { Feather } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useLanguage } from '@/i18n/Language';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '@/services/apiClient';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { formatElapsedDuration, formatWorkoutVolume } from '../workoutFormat';
import { Button, Failure, IconButton, Loading, ui } from './ui';
import { WorkoutExerciseResults, type WorkoutExercise } from './WorkoutExerciseResults';

export type WorkoutDetailData = Readonly<{
  title: string;
  startedAt: string;
  endedAt: string;
  volumeKg?: string;
  reps?: number;
  exercises: readonly WorkoutExercise[];
}>;

type WorkoutAuthor = Readonly<{ name: string; avatar: React.ReactNode }>;

type WorkoutDetailProps = Readonly<{
  workout?: WorkoutDetailData;
  author: WorkoutAuthor;
  error: Error | null;
  onRetry: () => void;
  onBack: () => void;
  backLabel: string;
  showShare?: boolean;
  onShare?: () => void;
  onEdit?: () => void;
  onSelectExercise?: (exerciseId: number) => void;
  closedRoundNotice?: boolean;
  /** Shown above the summary, e.g. to switch between collaborators' workouts. */
  pager?: React.ReactNode;
}>;

export function WorkoutDetail({
  workout,
  author,
  error,
  onRetry,
  onBack,
  backLabel,
  showShare = false,
  onShare,
  onEdit,
  onSelectExercise,
  closedRoundNotice = false,
  pager,
}: WorkoutDetailProps) {
  const p = usePalette();
  const language = useLanguage();
  const canEdit = Boolean(workout && onEdit);
  const canShare = Boolean(workout && showShare && onShare);

  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <View style={[styles.header, { borderBottomColor: p.line }]}>
        <View style={[styles.frame, ui.row, styles.headerContent]}>
          <IconButton icon="arrow-left" label={backLabel} onPress={onBack} />
          <Text accessibilityRole="header" style={[ui.heading, styles.fill, { color: p.ink }]}>
            {getTranslation(language)('training.workoutDetail_716d83')}
          </Text>
          {canEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={getTranslation(language)('training.editWorkout')}
              onPress={onEdit}
              style={({ pressed }) => [styles.editAction, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
                {getTranslation(language)('training.edit')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <FlatList
        data={workout?.exercises ?? []}
        keyExtractor={(slot) => String(slot.id)}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={ExerciseSeparator}
        ListHeaderComponent={
          workout ? (
            <View style={styles.summarySection}>
              {pager}
              <WorkoutSummary workout={workout} author={author} />
              {closedRoundNotice && canEdit ? <ClosedRoundTooltipBanner /> : null}
              <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
                {getTranslation(language)('training.exerciseResults_5824c0')}
              </Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <WorkoutDetailEmpty hasWorkout={Boolean(workout)} error={error} onRetry={onRetry} />
        }
        renderItem={({ item, index }) => (
          <WorkoutExerciseResults
            position={index}
            exercise={item}
            onPress={
              onSelectExercise && item.exerciseId !== undefined
                ? () => onSelectExercise(item.exerciseId!)
                : undefined
            }
          />
        )}
      />
      {canShare ? (
        <View
          style={[styles.footer, { backgroundColor: p['surface-100'], borderTopColor: p.line }]}
        >
          <View style={[styles.frame, styles.footerContent]}>
            <Button
              title={getTranslation(language)('training.shareToFeed_97c2f4')}
              icon="share"
              onPress={onShare!}
            />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function WorkoutDetailEmpty({
  hasWorkout,
  error,
  onRetry,
}: Readonly<{ hasWorkout: boolean; error: Error | null; onRetry: () => void }>) {
  const p = usePalette();
  const language = useLanguage();
  if (hasWorkout) {
    return (
      <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
        {getTranslation(language)('training.noExercisesWereRecorded_539dc3')}
      </Text>
    );
  }
  const unavailable = error instanceof ApiError && error.status === 404;
  return (
    <View style={ui.gap}>
      {!error ? <Loading /> : null}
      {unavailable ? (
        <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
          {getTranslation(language)('training.thisWorkoutIsNoLongerAvailable_ac92e6')}
        </Text>
      ) : null}
      {error && !unavailable ? <Failure error={error} retry={onRetry} /> : null}
    </View>
  );
}

function WorkoutSummary({
  workout,
  author,
}: Readonly<{ workout: WorkoutDetailData; author: WorkoutAuthor }>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const completed = new Date(workout.endedAt);
  const elapsedSeconds = Math.max(
    0,
    Math.floor((completed.getTime() - Date.parse(workout.startedAt)) / 1000),
  );
  const completionDate = completed.toLocaleDateString(es ? 'es' : undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const completionTime = completed.toLocaleTimeString(es ? 'es' : undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  const sets = workout.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);

  return (
    <View style={[ui.card, styles.summary, { backgroundColor: p['surface-200'] }]}>
      <View style={styles.identity}>
        <Text accessibilityRole="header" style={[textStyles['title-lg'], { color: p.ink }]}>
          {workout.title}
        </Text>
        <View testID="workout-detail-author" style={ui.row}>
          <View
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {author.avatar}
          </View>
          <View style={styles.fill}>
            <Text style={[textStyles.label, { color: p.ink }]}>{author.name}</Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {completionDate} · {completionTime}
            </Text>
          </View>
        </View>
      </View>
      <View style={[styles.metrics, { borderColor: p.line }]}>
        <MetricRow
          testID="workout-detail-primary-metrics"
          metrics={[
            {
              label: getTranslation(language)('training.duration_c00c5f'),
              value: formatElapsedDuration(elapsedSeconds),
            },
            {
              label: getTranslation(language)('training.volume_bbc801'),
              value: formatWorkoutVolume(workout.volumeKg),
            },
            {
              label: getTranslation(language)('training.exercises_3f75d2'),
              value: workout.exercises.length.toLocaleString(es ? 'es' : undefined),
            },
          ]}
        />
        <MetricRow
          testID="workout-detail-secondary-metrics"
          divided
          metrics={[
            {
              label: getTranslation(language)('training.sets_3ae183'),
              value: sets.toLocaleString(),
            },
            {
              label: getTranslation(language)('training.reps_523160'),
              value: workout.reps?.toLocaleString() ?? '—',
            },
          ]}
        />
      </View>
    </View>
  );
}

function MetricRow({
  testID,
  metrics,
  divided = false,
}: Readonly<{
  testID: string;
  metrics: readonly { label: string; value: string }[];
  divided?: boolean;
}>) {
  const p = usePalette();
  return (
    <View
      testID={testID}
      style={[styles.metricRow, divided && [styles.secondaryMetricRow, { borderColor: p.line }]]}
    >
      {metrics.map(({ label, value }, index) => (
        <View
          key={label}
          style={[styles.metric, index > 0 && styles.metricDivider, { borderColor: p.line }]}
        >
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{label}</Text>
          <Text style={[textStyles['title-md'], styles.tabular, { color: p.ink }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function ClosedRoundTooltipBanner() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const [open, setOpen] = useState(false);

  return (
    <View
      testID="closed-league-round-notice"
      style={[
        styles.noticeCard,
        { backgroundColor: p['surface-200'], borderColor: p['line-strong'] },
      ]}
    >
      <View style={[ui.row, styles.noticeHeader]}>
        <Feather name="info" size={16} color={p.info} accessible={false} />
        <Text style={[textStyles['body-sm'], styles.fill, { color: p.ink }]}>
          {t('training.closedLeagueRoundNotice')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('training.closedLeagueRoundInfo')}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((current) => !current)}
          style={styles.infoButton}
        >
          <Feather name={open ? 'chevron-up' : 'help-circle'} size={18} color={p['ink-muted']} />
        </Pressable>
      </View>
      {open ? (
        <Text
          testID="closed-league-round-tooltip"
          style={[textStyles['body-sm'], { color: p['ink-muted'] }]}
        >
          {t('training.closedLeagueRoundTooltip')}
        </Text>
      ) : null}
    </View>
  );
}

function ExerciseSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  frame: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  fill: { flex: 1, minWidth: 0 },
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  headerContent: {
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-3'],
  },
  editAction: {
    minHeight: sizes['tap-min'],
    minWidth: sizes['tap-min'],
    paddingHorizontal: spacing['space-2'],
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    padding: spacing['space-4'],
    paddingBottom: spacing['space-8'],
  },
  summarySection: { gap: spacing['space-5'], marginBottom: spacing['space-4'] },
  summary: { gap: spacing['space-4'] },
  identity: { gap: spacing['space-3'] },
  metrics: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  metricRow: { flexDirection: 'row', paddingVertical: spacing['space-3'] },
  secondaryMetricRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: 0 },
  metric: {
    flex: 1,
    minWidth: 0,
    gap: spacing['space-1'],
    paddingRight: spacing['space-2'],
  },
  metricDivider: { borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: spacing['space-3'] },
  tabular: { fontVariant: ['tabular-nums'] },
  separator: { height: spacing['space-3'] },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
  footerContent: {
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-3'],
  },
  noticeCard: {
    padding: spacing['space-3'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    gap: spacing['space-2'],
  },
  noticeHeader: { gap: spacing['space-2'] },
  infoButton: {
    minWidth: sizes['tap-min'],
    minHeight: sizes['tap-min'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
