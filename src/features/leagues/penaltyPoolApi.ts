import { apiClient } from '@/services/apiClient';
import { z } from 'zod/v4';

export const MAX_PENALTIES = 20;
export const MAX_PENALTY_LENGTH = 120;

const penalties = z.array(z.string().min(1)).max(MAX_PENALTIES);
const poolSchema = z.object({
  active_penalties: penalties,
  configured_penalties: penalties,
  takes_effect_at: z.iso.datetime({ offset: true }).nullable(),
});

export const penaltyPoolApi = {
  get: (leagueId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/${leagueId}/penalty-pool`, { schema: poolSchema, signal }),
  save: (leagueId: number, entries: string[]) =>
    apiClient.put(
      `/api/v1/leagues/${leagueId}/penalty-pool`,
      { penalties: entries },
      { schema: poolSchema },
    ),
};
