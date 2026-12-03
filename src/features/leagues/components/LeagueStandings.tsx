import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { AnchoredPicker } from '@/components/AnchoredPicker';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { AnimatedTextSelector } from '@/components/AnimatedTextSelector';
import { screenContentStyle } from '@/components/ScreenHeader';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { ApiError } from '@/services/apiClient';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { leaguesApi, leagueViewGcTime } from '../api';
import {
  legacyScoringRules,
  type ComposeLeagueResult,
  type LeagueContribution,
  type ScoreHistoryMember,
  type ScoringFormula,
  type StandingRow,
} from '../schemas';
import { roundFrequencyLabel, roundSchedule, useLeagueRounds } from '../roundSchedule';
import { scoringFormulaLabel } from '../scoringRules';
import { LeagueContributionRow } from './LeagueContributionRow';
import { LeagueFormulaInfo } from './LeagueFormulaInfo';
import { LeagueRoundPicker, type RoundSelection } from './LeagueRoundPicker';
import { roundRange } from '../scoreDisplay';
import { LeagueScoreHistory } from './LeagueScoreHistory';
import { LeagueAction, LeagueRankingRow, leagueStyles } from './LeagueUI';

function roundOptions(
  catalog: Awaited<ReturnType<typeof leaguesApi.rounds>> | undefined,
  language: 'en' | 'es',
) {
  const options: { value: RoundSelection; label: string; detail?: string }[] = [
    { value: null, label: getTranslation(language)('socialAdditional.allRounds_0fa840') },
  ];
  if (catalog) {
    const { timezone, current_round_id } = catalog;
    const current = catalog.rounds.find((round) => round.id === current_round_id);
    options.push({
      value: 'current',
      label: getTranslation(language)('socialAdditional.currentRound_2b8f19'),
      detail: current ? roundSchedule(current, timezone, language) : undefined,
    });
    for (const round of catalog.rounds) {
      if (round.id !== current_round_id)
        options.push({
          value: round.id,
          label: roundRange(round.start_at, round.end_at, timezone, language),
          detail: roundFrequencyLabel(round.round_frequency, language),
        });
    }
  }
  return options;
}

export function LeagueStandings({
  accountId,
  leagueId,
  header,
  active = true,
  onBack,
  onShareResult,
}: Readonly<{
  accountId: number;
  leagueId: number;
  header?: React.ReactNode;
  active?: boolean;
  onBack?: () => void;
  onShareResult?: (draft: ComposeLeagueResult) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);

  const p = usePalette();
  const [view, setView] = useState<'rankings' | 'breakdown'>('rankings');
  const [roundSelection, setRoundSelection] = useState<RoundSelection>('current');
  const [aggregateFormula, setAggregateFormula] = useState<ScoringFormula>();
  const [member, setMember] = useState<ScoreHistoryMember | null>(null);
  const rounds = useLeagueRounds(accountId, leagueId, active);
  const savedResults = useQuery({
    gcTime: leagueViewGcTime,
    queryKey: ['leagues', accountId, leagueId, 'results', 'saved'],
    enabled: active && Boolean(onShareResult),
    queryFn: ({ signal }) => leaguesApi.savedResults(leagueId, signal),
  });
  const roundId = roundSelection === 'current' ? rounds.data?.current_round_id : roundSelection;
  const closedRoundResult =
    typeof roundId === 'number' && roundId !== rounds.data?.current_round_id
      ? (savedResults.data?.find((item) => item.round_id === roundId) ?? null)
      : null;
  const catalog = rounds.data?.rounds ?? [];
  const formulas = [
    ...new Set(catalog.map((round) => (round.scoring_rules ?? legacyScoringRules).formula)),
  ];
  const currentRules =
    catalog.find(({ id }) => id === rounds.data?.current_round_id)?.scoring_rules ??
    legacyScoringRules;
  const selectedRules =
    catalog.find(({ id }) => id === roundId)?.scoring_rules ?? legacyScoringRules;
  const cumulativeFormula =
    aggregateFormula && formulas.includes(aggregateFormula)
      ? aggregateFormula
      : currentRules.formula;
  const scope = roundId === null ? cumulativeFormula : roundId;
  const requestScope = roundId === null && formulas.length === 1 ? null : scope;
  const rankings = useInfiniteQuery({
    gcTime: leagueViewGcTime,
    queryKey: ['leagues', accountId, leagueId, 'rankings', scope],
    initialPageParam: 0,
    enabled: active && view === 'rankings' && roundId !== undefined && rounds.isSuccess,
    queryFn: ({ pageParam, signal }) =>
      leaguesApi.standingsPage(leagueId, requestScope ?? null, pageParam, signal),
    getNextPageParam: (page) => page.next_offset ?? undefined,
  });
  const contributions = useInfiniteQuery({
    gcTime: leagueViewGcTime,
    queryKey: ['leagues', accountId, leagueId, 'contributions', scope],
    initialPageParam: 0,
    enabled: active && view === 'breakdown' && roundId !== undefined && rounds.isSuccess,
    queryFn: ({ pageParam, signal }) =>
      leaguesApi.contributions(leagueId, requestScope ?? null, pageParam, signal),
    getNextPageParam: (page) => page.next_offset ?? undefined,
  });
  useHardwareBack(() => {
    if (member) {
      setMember(null);
      return true;
    }
    if (!onBack) return false;
    onBack();
    return true;
  }, active);
  if (member && rounds.data) {
    return (
      <LeagueScoreHistory
        accountId={accountId}
        leagueId={leagueId}
        member={member}
        timezone={rounds.data.timezone}
        active={active}
        onBack={() => setMember(null)}
      />
    );
  }
  const options = roundOptions(rounds.data, language);
  const lastRoundLosers = new Set(rounds.data?.last_round_loser_user_ids ?? []);
  const lastRoundLoserStreaks = rounds.data?.last_round_loser_streaks ?? {};
  const showingRankings = view === 'rankings';
  const page = showingRankings ? rankings : contributions;
  const next = () => {
    void page.fetchNextPage({ cancelRefetch: false });
  };
  const initialError = rounds.error ?? (page.data ? null : page.error);
  const rows: (StandingRow | LeagueContribution)[] = showingRankings
    ? Array.from(
        new Map(
          rankings.data?.pages
            .flatMap((page) => page.items)
            .map((row) => [row.user_id, row] as const),
        ).values(),
      )
    : Array.from(
        new Map(
          contributions.data?.pages
            .flatMap((page) => page.items)
            .map((row) => [row.session_id, row] as const),
        ).values(),
      );
  function renderPagination() {
    if (page.isFetchingNextPage)
      return (
        <ActivityIndicator
          color={p.brand}
          accessibilityLabel={
            showingRankings
              ? getTranslation(language)('socialAdditional.loadingMoreStandings_072495')
              : getTranslation(language)('socialAdditional.loadingMoreContributions_d662e1')
          }
        />
      );
    if (page.isFetchNextPageError)
      return (
        <LeagueAction
          label={
            showingRankings
              ? getTranslation(language)('socialAdditional.retryMoreStandings_4e5863')
              : getTranslation(language)('socialAdditional.retryMoreContributions_7020d8')
          }
          onPress={next}
        />
      );
    return null;
  }

  function renderStatus() {
    const loadError = showingRankings
      ? getTranslation(language)('socialAdditional.couldNotLoadStandings_a6d463')
      : getTranslation(language)('socialAdditional.couldNotLoadThePointsBreakdown_b85c60');
    if (initialError)
      return (
        <>
          <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
            {initialError instanceof ApiError && initialError.status === 409
              ? getTranslation(language)(
                  'socialAdditional.standingsAreUnavailableBecauseThisOlder_36df2d',
                )
              : loadError}
          </Text>
          <LeagueAction
            label={
              showingRankings
                ? getTranslation(language)('socialAdditional.retryStandings_097aa3')
                : getTranslation(language)('socialAdditional.retryPointsBreakdown_32441c')
            }
            onPress={() => (rounds.isError ? rounds.refetch() : page.refetch())}
          />
        </>
      );
    if (page.isPending)
      return (
        <ActivityIndicator
          color={p.brand}
          accessibilityLabel={
            showingRankings
              ? getTranslation(language)('socialAdditional.loadingStandings_46cb74')
              : getTranslation(language)('socialAdditional.loadingPointsBreakdown_d6377f')
          }
        />
      );
    return null;
  }

  return (
    <FlatList
      key={view}
      data={rows}
      keyExtractor={(item) => String('position' in item ? item.user_id : item.session_id)}
      contentContainerStyle={[
        screenContentStyle,
        {
          paddingTop: spacing['space-3'],
          paddingBottom: spacing['space-8'],
          gap: spacing['space-3'],
        },
      ]}
      ListHeaderComponent={
        <View style={leagueStyles.section}>
          {header}
          {rounds.data ? (
            <>
              <LeagueRoundPicker
                selection={roundSelection}
                options={options}
                onSelect={setRoundSelection}
              />
              {roundId === null && formulas.length > 1 ? (
                <AnchoredPicker
                  selection={cumulativeFormula}
                  options={formulas.map((formula) => ({
                    value: formula,
                    label: scoringFormulaLabel(formula, language),
                  }))}
                  onSelect={setAggregateFormula}
                  labelPrefix={getTranslation(language)('leagues.cumulativeScoringFormula')}
                  fallbackLabel={getTranslation(language)('leagues.cumulativeScoringFormula')}
                  closeLabel={getTranslation(language)('leagues.closeScoringMenu')}
                  icon="calculator-outline"
                />
              ) : null}
              <LeagueFormulaInfo
                key={scope}
                formula={roundId === null ? cumulativeFormula : selectedRules.formula}
                rules={roundId === null ? undefined : selectedRules}
              />
              {closedRoundResult && onShareResult ? (
                <View
                  style={{
                    gap: spacing['space-2'],
                    borderRadius: radii['radius-md'],
                    borderWidth: 1,
                    borderColor: p['line-strong'],
                    backgroundColor: p['surface-200'],
                    padding: spacing['space-3'],
                  }}
                >
                  {closedRoundResult.author_is_loser && closedRoundResult.selected_penalty ? (
                    <Text style={[textStyles['body-sm'], { color: p.ink }]}>
                      {t('leaguePosts.assignedPenalty')}: {closedRoundResult.selected_penalty}
                    </Text>
                  ) : null}
                  {closedRoundResult.already_shared ? (
                    <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                      {t('leaguePosts.resultShared')}
                    </Text>
                  ) : (
                    <LeagueAction
                      compact
                      variant="positive"
                      icon="share-social-outline"
                      label={t(
                        closedRoundResult.author_is_loser && closedRoundResult.has_penalty
                          ? 'leaguePosts.sharePenalty'
                          : 'leaguePosts.shareResult',
                      )}
                      onPress={() =>
                        onShareResult({
                          leagueId,
                          resultId: closedRoundResult.result_id,
                          mode:
                            closedRoundResult.author_is_loser && closedRoundResult.has_penalty
                              ? 'penalty'
                              : 'result',
                        })
                      }
                    />
                  )}
                </View>
              ) : null}
              <View
                accessibilityRole="tablist"
                accessibilityLabel={getTranslation(language)(
                  'socialAdditional.standingsViews_cb4a0a',
                )}
                style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: p.line }}
              >
                <AnimatedTextSelector
                  role="tab"
                  label={getTranslation(language)('socialAdditional.rankings_b17744')}
                  selected={showingRankings}
                  reduceMotion
                  equalWidth
                  onPress={() => setView('rankings')}
                />
                <AnimatedTextSelector
                  role="tab"
                  label={getTranslation(language)('socialAdditional.pointsBreakdown_253f29')}
                  selected={!showingRankings}
                  reduceMotion
                  equalWidth
                  onPress={() => setView('breakdown')}
                />
              </View>
            </>
          ) : null}
          {renderStatus()}
        </View>
      }
      ListEmptyComponent={
        (page.isSuccess ? (
          <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
            {showingRankings
              ? getTranslation(language)('socialAdditional.noStandingsYet_eeae24')
              : getTranslation(language)('socialAdditional.noCreditedWorkoutsInThisPeriod_1df832')}
          </Text>
        ) : null) ?? undefined
      }
      renderItem={({ item }) =>
        'position' in item ? (
          <LeagueRankingRow
            row={item}
            accountId={accountId}
            current={item.user_id === accountId}
            lastRoundLoser={roundSelection === 'current' && lastRoundLosers.has(item.user_id)}
            losingStreak={
              roundSelection === 'current'
                ? (lastRoundLoserStreaks[String(item.user_id)] ??
                  (lastRoundLosers.has(item.user_id) ? 1 : 0))
                : 0
            }
            onPress={() => setMember(item)}
          />
        ) : (
          <LeagueContributionRow
            item={item}
            member={item}
            onOpen={() => setMember(item)}
            accountId={accountId}
            timezone={rounds.data?.timezone ?? 'UTC'}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (active && page.hasNextPage && !page.isFetching && !page.isFetchNextPageError) next();
      }}
      ListFooterComponent={renderPagination() ?? undefined}
    />
  );
}
