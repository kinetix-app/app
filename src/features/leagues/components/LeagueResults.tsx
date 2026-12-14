import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Text, View } from 'react-native';
import { radii, shadows, spacing, textStyles, usePalette } from '@/theme/tokens';
import { leaguesApi } from '../api';
import { LeagueAction, LeagueRankingRow } from './LeagueUI';
import type { ComposeLeagueResult, PendingResult } from '../schemas';
import { LeaguePenaltyRoulette } from './LeaguePenaltyRoulette';

export function LeagueResults({
  accountId,
  leagueId,
  active = true,
  timezone,
  onShareResult,
}: Readonly<{
  accountId: number;
  leagueId: number;
  active?: boolean;
  timezone?: string | null;
  onShareResult?: (draft: ComposeLeagueResult) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);

  const p = usePalette();
  const cache = useQueryClient();
  const acknowledging = useRef(false);
  const [revealedResultId, setRevealedResultId] = useState<number | null>(null);
  const key = ['leagues', accountId, leagueId, 'results', 'pending'];
  const query = useQuery({
    queryKey: key,
    enabled: active,
    queryFn: ({ signal }) => leaguesApi.pendingResults(leagueId, signal),
  });
  const acknowledge = useMutation({
    mutationFn: (id: number) => leaguesApi.acknowledge(leagueId, id),
    onSettled: () => {
      acknowledging.current = false;
    },
    onSuccess: (_, id) => {
      cache.setQueryData<PendingResult[]>(key, (results) =>
        results?.filter((result) => result.id !== id),
      );
      void cache.invalidateQueries({ queryKey: key });
      void cache.invalidateQueries({
        queryKey: ['leagues', accountId, leagueId, 'results', 'saved'],
      });
    },
  });
  const result = query.data?.[0];
  const losers =
    result?.standings.filter((row) => result.loser_user_ids.includes(row.user_id)) ?? [];
  const viewerIsLoser = Boolean(result?.loser_user_ids.includes(accountId));
  const hasPenaltyOptions = Boolean(result?.penalty_options?.length);
  const showPenaltyRoulette = viewerIsLoser && hasPenaltyOptions;
  const penaltyRevealed = result !== undefined && revealedResultId === result.id;

  function shareAndAcknowledge(mode: 'result' | 'penalty') {
    if (!result || !onShareResult) return;
    if (!acknowledging.current) {
      acknowledging.current = true;
      acknowledge.mutate(result.id);
    }
    onShareResult({ leagueId, resultId: result.id, mode });
  }

  if (!active) return null;
  if (query.isPending)
    return (
      <ActivityIndicator accessibilityLabel={t('socialAdditional.loadingLeagueResults_335f66')} />
    );
  if (query.isError && !result)
    return (
      <View>
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {t('socialAdditional.couldNotLoadLeagueResults_df9ef3')}
        </Text>
        <LeagueAction
          label={t('socialAdditional.retryResults_057782')}
          onPress={() => {
            void query.refetch();
          }}
        />
      </View>
    );
  if (!result) return null;
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    ...(timezone ? { timeZone: timezone } : {}),
  });
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View
        accessibilityViewIsModal
        style={{
          flex: 1,
          justifyContent: 'center',
          backgroundColor: p.scrim,
          padding: spacing['space-5'],
        }}
      >
        <View
          style={{
            maxHeight: '90%',
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            borderRadius: radii['radius-xl'],
            overflow: 'hidden',
            backgroundColor: p['surface-200'],
            boxShadow: shadows()['shadow-pop'],
          }}
        >
          <ScrollView
            contentContainerStyle={{
              padding: spacing['space-5'],
              gap: spacing['space-3'],
            }}
          >
            <Text accessibilityRole="header" style={[textStyles['title-lg'], { color: p.ink }]}>
              {t('socialAdditional.roundResult_e4c4c8')}
            </Text>
            <Text style={[textStyles.body, { color: p.ink }]}>
              {date.format(new Date(result.start_at))} – {date.format(new Date(result.end_at))}
            </Text>
            <Text style={[textStyles.body, { color: p.ink }]}>
              {losers.length
                ? `${t('socialAdditional.lowestScore_833e0b')}: ${losers.map((row) => row.display_name ?? t('socialAdditional.member_10100e')).join(', ')}`
                : t('socialAdditional.noLosingOutcomeForThisRound_2d02c6')}
            </Text>
            {showPenaltyRoulette ? (
              <LeaguePenaltyRoulette
                key={`${accountId}:${leagueId}:${result.id}`}
                leagueId={leagueId}
                resultId={result.id}
                options={result.penalty_options!}
                onRevealed={() => setRevealedResultId(result.id)}
              />
            ) : null}
            {showPenaltyRoulette && penaltyRevealed && onShareResult ? (
              <View
                style={{
                  gap: spacing['space-2'],
                  borderRadius: radii['radius-md'],
                  borderWidth: 1,
                  borderColor: p['line-strong'],
                  backgroundColor: p['surface-300'],
                  padding: spacing['space-3'],
                }}
              >
                <Text style={[textStyles.body, { color: p.ink }]}>
                  {t('leaguePosts.penaltyRevealedPrompt')}
                </Text>
                <LeagueAction
                  label={t('leaguePosts.sharePenalty')}
                  icon="share-social-outline"
                  variant="positive"
                  disabled={acknowledge.isPending}
                  onPress={() => shareAndAcknowledge('penalty')}
                />
              </View>
            ) : null}
            <Text accessibilityRole="header" style={[textStyles.body, { color: p.ink }]}>
              {t('socialAdditional.finalStandings_98dfa9')}
            </Text>
            {result.standings.map((row) => (
              <LeagueRankingRow
                accountId={accountId}
                key={row.user_id}
                row={row}
                current={row.user_id === accountId}
              />
            ))}
            {acknowledge.isError ? (
              <Text accessibilityRole="alert" style={{ color: p.danger }}>
                {t('socialAdditional.couldNotAcknowledgeThisResultPlease_e9b116')}
              </Text>
            ) : null}
            {!showPenaltyRoulette && onShareResult ? (
              <LeagueAction
                label={t('leaguePosts.shareResult')}
                icon="share-social-outline"
                variant="positive"
                disabled={acknowledge.isPending}
                onPress={() => shareAndAcknowledge('result')}
              />
            ) : null}
            <LeagueAction
              label={
                acknowledge.isPending
                  ? t('socialAdditional.saving_444c23')
                  : t('socialAdditional.gotIt_b12e36')
              }
              variant="primary"
              disabled={acknowledge.isPending}
              onPress={() => {
                if (acknowledging.current) return;
                acknowledging.current = true;
                acknowledge.mutate(result.id);
              }}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
