import { apiClient } from '@/services/apiClient';
import { z } from 'zod/v4';

const penaltyDrawSchema = z.object({
  selected_index: z.number().int().nonnegative(),
  penalty: z.string().min(1),
});

export function revealPenalty(leagueId: number, resultId: number) {
  return apiClient.post(`/api/v1/leagues/${leagueId}/results/${resultId}/spin`, undefined, {
    schema: penaltyDrawSchema,
  });
}
