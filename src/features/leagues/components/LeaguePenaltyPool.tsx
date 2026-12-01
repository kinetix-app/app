import React, { useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLanguage, useTranslation } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { textStyles, usePalette } from '@/theme/tokens';
import { penaltyPoolApi } from '../penaltyPoolApi';
import { LeaguePenaltyEditor, PenaltyEntries } from './LeaguePenaltyEditor';
import { LeagueAction, LeagueCard, leagueStyles } from './LeagueUI';

export function LeaguePenaltyPool({
  accountId,
  leagueId,
  canEdit,
  timezone,
}: Readonly<{ accountId: number; leagueId: number; canEdit: boolean; timezone: string | null }>) {
  const t = useTranslation();
  const language = useLanguage();
  const p = usePalette();
  const cache = useQueryClient();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [input, setInput] = useState('');
  const saving = useRef(false);
  const key = ['leagues', accountId, leagueId, 'penalty-pool'];
  const pool = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => penaltyPoolApi.get(leagueId, signal),
  });
  const save = useMutation({
    mutationFn: (entries: string[]) => penaltyPoolApi.save(leagueId, entries),
    onMutate: () => cache.cancelQueries({ queryKey: key, exact: true }),
    onSuccess: (updated) => {
      cache.setQueryData(key, updated);
      setDraft(null);
      setInput('');
    },
    onSettled: () => {
      saving.current = false;
    },
  });

  function edit(entries: string[] | null) {
    setDraft(entries);
    setInput('');
    save.reset();
  }

  const data = pool.data;
  const nextDate = data?.takes_effect_at
    ? new Intl.DateTimeFormat(language, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone ?? 'UTC',
      }).format(new Date(data.takes_effect_at))
    : null;
  const changed = Boolean(
    data &&
    draft &&
    (draft.length !== data.configured_penalties.length ||
      draft.some((item, index) => item !== data.configured_penalties[index])),
  );

  return (
    <LeagueCard>
      <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
        {t('leaguePenaltyPool.title')}
      </Text>
      {pool.isPending ? (
        <ActivityIndicator color={p.brand} accessibilityLabel={t('leaguePenaltyPool.loading')} />
      ) : null}
      {pool.isError && !data ? (
        <>
          <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
            {t('leaguePenaltyPool.loadError')}
          </Text>
          <LeagueAction
            label={t('leaguePenaltyPool.retry')}
            disabled={pool.isFetching}
            onPress={() => void pool.refetch()}
          />
        </>
      ) : null}
      {data ? (
        <>
          <PenaltyEntries entries={data.active_penalties} empty={t('leaguePenaltyPool.empty')} />
          {draft && canEdit ? (
            <>
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                {t('leaguePenaltyPool.editTiming')}
              </Text>
              <LeaguePenaltyEditor
                entries={draft}
                input={input}
                onInputChange={setInput}
                onChange={(entries) => {
                  save.reset();
                  setDraft(entries);
                }}
                disabled={save.isPending}
              />
              {save.isError ? (
                <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
                  {t(saveErrorKey(save.error))}
                </Text>
              ) : null}
              <View style={[leagueStyles.row, { flexWrap: 'wrap' }]}>
                <LeagueAction
                  compact
                  label={t(save.isPending ? 'leaguePenaltyPool.saving' : 'leaguePenaltyPool.save')}
                  variant="primary"
                  disabled={save.isPending || !changed || Boolean(input.trim())}
                  onPress={() => {
                    if (saving.current) return;
                    saving.current = true;
                    save.mutate(draft);
                  }}
                />
                <LeagueAction
                  compact
                  label={t('leaguePenaltyPool.cancel')}
                  disabled={save.isPending}
                  onPress={() => edit(null)}
                />
              </View>
            </>
          ) : (
            <>
              {nextDate ? (
                <>
                  <Text accessibilityRole="header" style={[textStyles.label, { color: p.ink }]}>
                    {t('leaguePenaltyPool.nextPool', { date: nextDate })}
                  </Text>
                  <PenaltyEntries
                    entries={data.configured_penalties}
                    empty={t('leaguePenaltyPool.nextEmpty')}
                  />
                </>
              ) : null}
              {canEdit ? (
                <View style={{ alignItems: 'flex-start' }}>
                  <LeagueAction
                    compact
                    label={t('leaguePenaltyPool.edit')}
                    icon="pencil-outline"
                    onPress={() => edit(data.configured_penalties)}
                  />
                </View>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </LeagueCard>
  );
}

function saveErrorKey(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'leaguePenaltyPool.saveForbidden';
    if (error.status === 422) return 'leaguePenaltyPool.invalidPool';
  }
  return 'leaguePenaltyPool.saveError';
}
