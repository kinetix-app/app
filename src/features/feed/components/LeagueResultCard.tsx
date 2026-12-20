import { getTranslation } from '@/i18n/catalog';
import { useLanguage, type Language } from '@/i18n/Language';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { roundFrequencyLabel } from '@/features/leagues/roundSchedule';
import { roundRange } from '@/features/leagues/scoreDisplay';
import { scoringFormulaLabel } from '@/features/leagues/scoringRules';
import type { ScoringFormula } from '@/features/leagues/schemas';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import type { LeagueResultSummary } from '../schemas';

export function formatLeagueScore(
  score: string,
  formula: ScoringFormula,
  language: Language,
): string {
  const t = getTranslation(language);
  if (formula === 'workout_count') return t('leaguePosts.workoutsValue', { score });
  if (formula === 'training_minutes') return t('leaguePosts.minutesValue', { score });
  return t('leaguePosts.pointsValue', { score });
}

function resolveLoserNames(summary: LeagueResultSummary, language: Language): string[] {
  if (summary.loser_names.length) return summary.loser_names;
  const fallback = getTranslation(language)('socialAdditional.member_10100e');
  return summary.standings.filter((row) => row.is_loser).map((row) => row.display_name ?? fallback);
}

function LeaguePenaltyBanner({
  summary,
  loserNames,
}: Readonly<{
  summary: LeagueResultSummary;
  loserNames: readonly string[];
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  return (
    <View
      style={[
        styles.penaltyBox,
        {
          backgroundColor: p['surface-200'],
          borderColor: p.warning,
        },
      ]}
    >
      <View style={styles.penaltyHeader}>
        <Ionicons name="flame-outline" size={16} color={p.warning} />
        <Text style={[textStyles.label, { color: p.warning }]}>
          {t('leaguePosts.assignedPenalty')}
        </Text>
      </View>
      <Text style={[textStyles.body, { color: p.ink }]}>{summary.selected_penalty}</Text>
      {loserNames.length ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {t('leaguePosts.penalizedMembers', { names: loserNames.join(', ') })}
        </Text>
      ) : null}
    </View>
  );
}

export function LeagueResultCard({
  summary,
  isPenalty = false,
}: Readonly<{
  summary: LeagueResultSummary;
  isPenalty?: boolean;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const period = roundRange(summary.start_at, summary.end_at, summary.timezone ?? 'UTC', language);
  const formulaLabel = scoringFormulaLabel(summary.scoring_rules.formula, language);
  const frequencyLabel = roundFrequencyLabel(summary.round_frequency, language);
  const loserNames = resolveLoserNames(summary, language);
  const badgeBg = isPenalty ? p.warning : p['brand-soft'];
  const badgeColor = isPenalty ? p['surface-100'] : p['brand-ink'];

  return (
    <View
      testID={`league-result-card-${summary.result_id}`}
      style={[
        styles.card,
        {
          backgroundColor: p['surface-300'],
          borderColor: p['line-strong'],
        },
      ]}
    >
      <View style={styles.headerBlock}>
        <View style={styles.headerRow}>
          <Text style={[textStyles['title-md'], styles.titleText, { color: p.ink }]}>
            {summary.league_name}
          </Text>
          <View style={[styles.badge, { backgroundColor: badgeBg }]}>
            <Ionicons
              name={isPenalty ? 'flame-outline' : 'trophy-outline'}
              size={14}
              color={badgeColor}
            />
            <Text style={[textStyles.caption, { color: badgeColor, fontWeight: '600' }]}>
              {t(isPenalty ? 'leaguePosts.penaltyBadge' : 'leaguePosts.resultBadge')}
            </Text>
          </View>
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[textStyles['body-sm'], { color: p['ink-muted'] }]}
        >
          {period}
        </Text>
      </View>

      <View style={styles.metricsRow}>
        {summary.author_position !== null ? (
          <View style={[styles.metric, { backgroundColor: p['surface-200'], borderColor: p.line }]}>
            <Text style={[textStyles.caption, { color: p['ink-muted'] }]}>
              {t('leaguePosts.position')}
            </Text>
            <Text style={[textStyles['title-md'], styles.tabular, { color: p.ink }]}>
              {t('leaguePosts.positionOf', {
                position: summary.author_position,
                total: summary.participant_count,
              })}
            </Text>
          </View>
        ) : null}
        {summary.author_score !== null ? (
          <View style={[styles.metric, { backgroundColor: p['surface-200'], borderColor: p.line }]}>
            <Text style={[textStyles.caption, { color: p['ink-muted'] }]}>
              {t('leaguePosts.score')}
            </Text>
            <Text style={[textStyles['title-md'], styles.tabular, { color: p.ink }]}>
              {formatLeagueScore(summary.author_score, summary.scoring_rules.formula, language)}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.formulaRow}>
        <Ionicons name="calculator-outline" size={16} color={p['ink-muted']} />
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'], flex: 1 }]}>
          {t('leaguePosts.formula')}: {formulaLabel} · {frequencyLabel}
        </Text>
      </View>

      {summary.selected_penalty && (isPenalty || summary.author_is_loser) ? (
        <LeaguePenaltyBanner summary={summary} loserNames={loserNames} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    padding: spacing['space-3'],
    gap: spacing['space-3'],
  },
  headerBlock: {
    gap: spacing['space-1'],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
  titleText: {
    flex: 1,
    minWidth: 0,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: spacing['space-1'],
    paddingHorizontal: spacing['space-2'],
    paddingVertical: spacing['space-1'],
    borderRadius: radii['radius-pill'],
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing['space-2'],
  },
  metric: {
    flexGrow: 1,
    flexBasis: 120,
    borderRadius: radii['radius-sm'],
    borderWidth: 1,
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-2'],
    gap: spacing['space-1'],
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  formulaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
  penaltyBox: {
    borderRadius: radii['radius-sm'],
    borderWidth: 1.5,
    padding: spacing['space-3'],
    gap: spacing['space-1'],
  },
  penaltyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
});
