import { apiClient } from '@/services/apiClient';
import { inboxApi, pushDevicesApi } from '../api';

jest.mock('@/services/apiClient', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('inboxApi calls list, count, and read endpoints', async () => {
  const signal = new AbortController().signal;
  jest.mocked(apiClient.get).mockResolvedValueOnce([]);
  await inboxApi.list(null, signal);
  expect(apiClient.get).toHaveBeenCalledWith('/api/v1/me/notifications?limit=30', {
    schema: expect.any(Object),
    signal,
  });

  jest.mocked(apiClient.get).mockResolvedValueOnce([]);
  await inboxApi.list(42, signal);
  expect(apiClient.get).toHaveBeenCalledWith('/api/v1/me/notifications?limit=30&before_id=42', {
    schema: expect.any(Object),
    signal,
  });

  jest.mocked(apiClient.get).mockResolvedValueOnce(5);
  await inboxApi.count(signal);
  expect(apiClient.get).toHaveBeenCalledWith('/api/v1/me/notifications/unread-count', {
    schema: expect.any(Object),
    signal,
  });

  jest.mocked(apiClient.post).mockResolvedValue(undefined);
  await inboxApi.read(null);
  expect(apiClient.post).toHaveBeenCalledWith('/api/v1/me/notifications/read-all', {});

  await inboxApi.read(15);
  expect(apiClient.post).toHaveBeenCalledWith('/api/v1/me/notifications/15/read', {});
});

test('pushDevicesApi calls list, register, unregister, and sendTest endpoints', async () => {
  const signal = new AbortController().signal;
  jest.mocked(apiClient.get).mockResolvedValueOnce([]);
  await pushDevicesApi.list(signal);
  expect(apiClient.get).toHaveBeenCalledWith('/api/v1/me/push-devices', {
    schema: expect.any(Object),
    signal,
  });

  jest.mocked(apiClient.put).mockResolvedValueOnce({});
  await pushDevicesApi.register(
    'inst/1',
    { platform: 'android', provider: 'fcm', push_token: 'fcm_token_1234567890' },
    signal,
  );
  expect(apiClient.put).toHaveBeenCalledWith(
    '/api/v1/me/push-devices/inst%2F1',
    { platform: 'android', provider: 'fcm', push_token: 'fcm_token_1234567890' },
    { schema: expect.any(Object), signal },
  );

  jest.mocked(apiClient.delete).mockResolvedValueOnce(undefined);
  await pushDevicesApi.unregister('inst/1', signal);
  expect(apiClient.delete).toHaveBeenCalledWith('/api/v1/me/push-devices/inst%2F1', { signal });

  jest.mocked(apiClient.post).mockResolvedValueOnce({});
  await pushDevicesApi.sendTest(undefined, signal);
  expect(apiClient.post).toHaveBeenCalledWith(
    '/api/v1/me/push-devices/test',
    {},
    { schema: expect.any(Object), signal },
  );
});
