import React from 'react';
import { Text, View } from 'react-native';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { MAX_PENALTIES, MAX_PENALTY_LENGTH } from '../penaltyPoolApi';
import { LeagueIconButton, leagueStyles } from './LeagueUI';

export function LeaguePenaltyEditor({
  entries,
  input,
  onInputChange,
  onChange,
  disabled,
}: Readonly<{
  entries: string[];
  input: string;
  onInputChange: (input: string) => void;
  onChange: (entries: string[]) => void;
  disabled: boolean;
}>) {
  const t = useTranslation();
  const p = usePalette();
  const entry = input.trim();
  const entryError = validateEntry(entry, entries);
  const canAdd = !disabled && Boolean(entry) && !entryError && entries.length < MAX_PENALTIES;

  function addEntry() {
    if (!canAdd) return;
    onChange([...entries, entry]);
    onInputChange('');
  }

  return (
    <View style={{ gap: spacing['space-2'] }}>
      {entries.length ? (
        <PenaltyEntries
          entries={entries}
          empty={t('leaguePenaltyPool.nextEmpty')}
          disabled={disabled}
          onRemove={(index) => onChange(entries.filter((_, position) => position !== index))}
        />
      ) : null}
      {entries.length < MAX_PENALTIES ? (
        <View style={leagueStyles.row}>
          <View style={{ flex: 1 }}>
            <TextField
              accessibilityLabel={t('leaguePenaltyPool.newPenalty')}
              placeholder={t('leaguePenaltyPool.newPenalty')}
              value={input}
              editable={!disabled}
              invalid={entryError !== null}
              onChangeText={onInputChange}
              onSubmitEditing={addEntry}
              returnKeyType="done"
            />
          </View>
          <LeagueIconButton
            label={t('leaguePenaltyPool.add')}
            icon="add"
            disabled={!canAdd}
            onPress={addEntry}
          />
        </View>
      ) : (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {t('leaguePenaltyPool.limit')}
        </Text>
      )}
      {entryError ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {t(entryError)}
        </Text>
      ) : null}
    </View>
  );
}

export function PenaltyEntries({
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
              paddingVertical: onRemove ? 0 : spacing['space-2'],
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
  if (entry.includes('\0')) return 'leaguePenaltyPool.invalidPool';
  if ([...entry].length > MAX_PENALTY_LENGTH) return 'leaguePenaltyPool.tooLong';
  if (draft.some((penalty) => penalty.toLowerCase() === entry.toLowerCase()))
    return 'leaguePenaltyPool.duplicate';
  return null;
}
