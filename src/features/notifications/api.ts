import { apiClient } from '@/services/apiClient';
import {
  pushDeliverySummarySchema,
  pushDeviceListSchema,
  pushDeviceResponseSchema,
  type PushDeviceUpsertInput,
} from './schemas';

export const pushDevicesApi = {
  list: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/me/push-devices', { schema: pushDeviceListSchema, signal }),
  register: (installationId: string, body: PushDeviceUpsertInput, signal?: AbortSignal) =>
    apiClient.put(`/api/v1/me/push-devices/${encodeURIComponent(installationId)}`, body, {
      schema: pushDeviceResponseSchema,
      signal,
    }),
  unregister: (installationId: string, signal?: AbortSignal) =>
    apiClient.delete(`/api/v1/me/push-devices/${encodeURIComponent(installationId)}`, { signal }),
  sendTest: (
    body?: { title?: string; body?: string; data?: Record<string, string> },
    signal?: AbortSignal,
  ) =>
    apiClient.post('/api/v1/me/push-devices/test', body ?? {}, {
      schema: pushDeliverySummarySchema,
      signal,
    }),
};
