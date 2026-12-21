import { z } from 'zod/v4';
import { apiClient } from '@/services/apiClient';
const analysis = z.object({
  id: z.number(),
  question: z.enum(['weight_loss', 'muscle_gain']),
  language: z.enum(['es', 'en']),
  created_at: z.string(),
  answer: z.object({ assessment: z.string(), solution: z.string(), data_quality: z.string() }),
  metrics: z
    .object({ start: z.string(), end: z.string(), food_days_logged: z.number() })
    .passthrough(),
});
export type Question = 'weight_loss' | 'muscle_gain';
export const trainerApi = {
  history: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/me/trainer/history', { schema: z.array(analysis), signal }),
  analyze: (question: Question, language: 'es' | 'en', requestId: string) =>
    apiClient.post(
      '/api/v1/me/trainer/analyze',
      {
        question,
        language,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        request_id: requestId,
      },
      { schema: analysis, timeoutMs: 75000 },
    ),
};
