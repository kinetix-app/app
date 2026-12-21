import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { PageHeader } from '@/components/PageHeader';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { leaguesApi } from '../api';
import { LeagueAction, LeagueCard } from './LeagueUI';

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
  const title = penalty
    ? es
      ? 'Penalización asignada'
      : 'Assigned penalty'
    : es
      ? 'Resultados de la ronda'
      : 'Round results';
  return (
    <ScrollView contentContainerStyle={{ padding: spacing['space-4'], gap: spacing['space-4'] }}>
      <PageHeader
        title={title}
        subtitle={query.data?.league_name}
        backLabel={es ? 'Volver a notificaciones' : 'Back to notifications'}
        navigationLabel={es ? 'Notificaciones' : 'Notifications'}
        onBack={onBack}
      />
      {query.isPending ? <ActivityIndicator color={p.brand} /> : null}
      {query.isError ? (
        <LeagueCard>
          <Text style={{ color: p.ink }}>
            {unavailable
              ? es
                ? 'Este resultado ya no está disponible.'
                : 'This result is no longer available.'
              : es
                ? 'No se pudo cargar el resultado.'
                : 'Could not load the result.'}
          </Text>
          {!unavailable ? (
            <LeagueAction
              label={es ? 'Reintentar' : 'Retry'}
              onPress={() => void query.refetch()}
            />
          ) : null}
        </LeagueCard>
      ) : null}
      {query.data ? (
        <LeagueCard>
          <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
            {new Date(query.data.start_at).toLocaleDateString(language)}
            {' – '}
            {new Date(query.data.end_at).toLocaleDateString(language)}
          </Text>
          {penalty ? (
            <Text style={[textStyles['title-md'], { color: p.ink }]}>{query.data.penalty}</Text>
          ) : (
            query.data.standings.map((standing) => (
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
      ) : null}
    </ScrollView>
  );
}
