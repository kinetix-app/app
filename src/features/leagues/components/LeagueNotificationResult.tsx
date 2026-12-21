import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { PageHeader } from '@/components/PageHeader';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { leaguesApi } from '../api';
import type { NotifiedResult } from '../schemas';
import { LeagueAction, LeagueCard } from './LeagueUI';

function resultTitle(penalty: boolean, es: boolean) {
  if (penalty) return es ? 'Penalización asignada' : 'Assigned penalty';
  return es ? 'Resultados de la ronda' : 'Round results';
}

function errorCopy(unavailable: boolean, es: boolean) {
  if (unavailable) {
    return es ? 'Este resultado ya no está disponible.' : 'This result is no longer available.';
  }
  return es ? 'No se pudo cargar el resultado.' : 'Could not load the result.';
}

function ResultContent({
  data,
  penalty,
  language,
}: Readonly<{ data: NotifiedResult; penalty: boolean; language: string }>) {
  const p = usePalette();
  return (
    <LeagueCard>
      <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
        {new Date(data.start_at).toLocaleDateString(language)}
        {' – '}
        {new Date(data.end_at).toLocaleDateString(language)}
      </Text>
      {penalty ? (
        <Text style={[textStyles['title-md'], { color: p.ink }]}>{data.penalty}</Text>
      ) : (
        data.standings.map((standing) => (
          <View
            key={standing.user_id}
            style={{ flexDirection: 'row', justifyContent: 'space-between' }}
          >
            <Text style={{ color: p.ink }}>
              {standing.position}. {standing.display_name ?? '—'}
            </Text>
            <Text style={{ color: p.ink }}>{standing.score}</Text>
          </View>
        ))
      )}
    </LeagueCard>
  );
}

export function LeagueNotificationResult({
  accountId,
  resultId,
  penalty,
  onBack,
}: Readonly<{ accountId: number; resultId: number; penalty: boolean; onBack: () => void }>) {
  const language = useLanguage();
  const es = language === 'es';
  const p = usePalette();
  const query = useQuery({
    queryKey: ['leagues', accountId, 'notified-result', resultId, penalty],
    queryFn: ({ signal }) => leaguesApi.notifiedResult(resultId, penalty, signal),
    retry: false,
  });
  const unavailable = query.error instanceof ApiError && query.error.status === 404;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing['space-4'], gap: spacing['space-4'] }}>
      <PageHeader
        title={resultTitle(penalty, es)}
        subtitle={query.data?.league_name}
        backLabel={es ? 'Volver a notificaciones' : 'Back to notifications'}
        navigationLabel={es ? 'Notificaciones' : 'Notifications'}
        onBack={onBack}
      />
      {query.isPending ? <ActivityIndicator color={p.brand} /> : null}
      {query.isError ? (
        <LeagueCard>
          <Text style={{ color: p.ink }}>{errorCopy(unavailable, es)}</Text>
          {!unavailable ? (
            <LeagueAction
              label={es ? 'Reintentar' : 'Retry'}
              onPress={() => void query.refetch()}
            />
          ) : null}
        </LeagueCard>
      ) : null}
      {query.data ? (
        <ResultContent data={query.data} penalty={penalty} language={language} />
      ) : null}
    </ScrollView>
  );
}
