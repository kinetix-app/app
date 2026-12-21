import { apiClient } from '@/services/apiClient';
import {
  formCheckConsumeResponseSchema,
  subscriptionSchema,
  type FormCheckConsumeResponse,
  type Subscription,
} from './schemas';

export function subscriptionKey(accountId: number) {
  return ['subscriptions', accountId, 'me'] as const;
}

export const subscriptionsApi = {
  get(signal?: AbortSignal): Promise<Subscription> {
    return apiClient.get('/api/v1/me/subscription', {
      schema: subscriptionSchema,
      signal,
    });
  },
  activate(): Promise<Subscription> {
    return apiClient.post('/api/v1/me/subscription/activate', undefined, {
      schema: subscriptionSchema,
    });
  },
  cancel(): Promise<Subscription> {
    return apiClient.post('/api/v1/me/subscription/cancel', undefined, {
      schema: subscriptionSchema,
    });
  },
  restore(): Promise<Subscription> {
    return apiClient.post('/api/v1/me/subscription/restore', undefined, {
      schema: subscriptionSchema,
    });
  },
  consumeFormCheck(attemptId: string): Promise<FormCheckConsumeResponse> {
    return apiClient.post(
      '/api/v1/me/form-checks/consume',
      { attempt_id: attemptId },
      { schema: formCheckConsumeResponseSchema },
    );
  },
  updateTour(status: 'completed' | 'dismissed'): Promise<Subscription> {
    return apiClient.put('/api/v1/me/tour', { status }, { schema: subscriptionSchema });
  },
};
