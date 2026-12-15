import { getTranslation } from '@/i18n/catalog';
import { useQuery } from '@tanstack/react-query';
import { leaguesApi, leagueViewGcTime } from './api';
import { roundFrequencySchema, type LeagueRound, type RoundFrequency } from './schemas';
import { roundRange } from './scoreDisplay';

type Language = Parameters<typeof getTranslation>[0];

export function roundFrequencyLabel(frequency: RoundFrequency, language: Language) {
  return getTranslation(language)(`leagues.roundFrequency_${frequency}`);
}

export function roundFrequencyOptions(language: Language) {
  const t = getTranslation(language);
  return roundFrequencySchema.options.map((value) => ({
    value,
    label: roundFrequencyLabel(value, language),
    detail: t(`leagues.roundFrequencyHelp_${value}`),
  }));
}

export function roundSchedule(round: LeagueRound, timezone: string, language: Language) {
  return getTranslation(language)('leagues.roundScheduleValue', {
    frequency: roundFrequencyLabel(round.round_frequency, language),
    dates: roundRange(round.start_at, round.end_at, timezone, language),
  });
}

export function useLeagueRounds(accountId: number, leagueId: number, enabled = true) {
  return useQuery({
    gcTime: leagueViewGcTime,
    queryKey: ['leagues', accountId, leagueId, 'rounds'],
    queryFn: ({ signal }) => leaguesApi.rounds(leagueId, signal),
    enabled,
  });
}
