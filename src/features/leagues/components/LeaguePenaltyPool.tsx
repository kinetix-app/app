import React, { useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TextField } from '@/components/TextField';
import { useLanguage, useTranslation } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { MAX_PENALTIES, MAX_PENALTY_LENGTH, penaltyPoolApi } from '../penaltyPoolApi';
import { LeagueAction, LeagueCard, LeagueIconButton, leagueStyles } from './LeagueUI';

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

  const entry = input.trim();
  const entryError = draft ? validateEntry(entry, draft) : null;

  function addEntry() {
    if (!draft || !entry || entryError || saving.current) return;
    save.reset();
    setDraft([...draft, entry]);
    setInput('');
  }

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
              <PenaltyEntries
                entries={draft}
                empty={t('leaguePenaltyPool.nextEmpty')}
                disabled={save.isPending}
                onRemove={(index) => {
                  save.reset();
                  setDraft(draft.filter((_, position) => position !== index));
                }}
              />
              {draft.length < MAX_PENALTIES ? (
                <>
                  <TextField
                    accessibilityLabel={t('leaguePenaltyPool.newPenalty')}
                    placeholder={t('leaguePenaltyPool.newPenalty')}
                    value={input}
                    editable={!save.isPending}
                    invalid={entryError !== null}
                    onChangeText={setInput}
                    onSubmitEditing={addEntry}
                    returnKeyType="done"
                  />
                  {entryError ? (
                    <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
                      {t(entryError)}
                    </Text>
                  ) : null}
                  <LeagueAction
                    label={t('leaguePenaltyPool.add')}
                    icon="add-outline"
                    variant="positive"
                    disabled={!entry || entryError !== null || save.isPending}
                    onPress={addEntry}
                  />
                </>
              ) : (
                <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                  {t('leaguePenaltyPool.limit')}
                </Text>
              )}
              {save.isError ? (
                <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
                  {t(saveErrorKey(save.error))}
                </Text>
              ) : null}
              <LeagueAction
                label={t(save.isPending ? 'leaguePenaltyPool.saving' : 'leaguePenaltyPool.save')}
                variant="primary"
                disabled={save.isPending || !changed || Boolean(entry)}
                onPress={() => {
                  if (saving.current) return;
                  saving.current = true;
                  save.mutate(draft);
                }}
              />
              <LeagueAction
                label={t('leaguePenaltyPool.cancel')}
                disabled={save.isPending}
                onPress={() => edit(null)}
              />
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
                <LeagueAction
                  label={t('leaguePenaltyPool.edit')}
                  icon="pencil-outline"
                  onPress={() => edit(data.configured_penalties)}
                />
              ) : null}
            </>
          )}
        </>
      ) : null}
    </LeagueCard>
  );
}

function PenaltyEntries({
  entries,
  empty,
  disabled,
  onRemove,
}: Readonly<{
  entries: string[];
  empty: string;
  disabled?: boolean;
  onRemove?: (index: number) => void;
}>) {
  const p = usePalette();
  const t = useTranslation();
  if (!entries.length)
    return <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{empty}</Text>;
  return (
    <View style={{ gap: spacing['space-2'] }}>
      {entries.map((penalty, index) => (
        <View
          key={penalty}
          style={[
            leagueStyles.row,
            {
              backgroundColor: p['surface-300'],
              borderRadius: radii['radius-md'],
              paddingVertical: spacing['space-2'],
              paddingHorizontal: spacing['space-3'],
            },
          ]}
        >
          <Text style={[textStyles.body, { color: p.ink, flex: 1 }]}>{penalty}</Text>
          {onRemove ? (
            <LeagueIconButton
              label={t('leaguePenaltyPool.remove', { penalty })}
              disabled={disabled}
              icon="close"
              onPress={() => onRemove(index)}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function validateEntry(entry: string, draft: string[]) {
  if ([...entry].length > MAX_PENALTY_LENGTH) return 'leaguePenaltyPool.tooLong';
  if (draft.some((penalty) => penalty.toLowerCase() === entry.toLowerCase()))
    return 'leaguePenaltyPool.duplicate';
  return null;
}

function saveErrorKey(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'leaguePenaltyPool.saveForbidden';
    if (error.status === 422) return 'leaguePenaltyPool.invalidPool';
  }
  return 'leaguePenaltyPool.saveError';
}
