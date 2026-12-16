import { createPushDeviceStorage, type KeyValueStorage } from '../pushDeviceStorage';

jest.mock(
  '@react-native-async-storage/async-storage',
  () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }),
  { virtual: true },
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => '3e17c183-38a9-4b5c-b953-000000000999',
}));

function makeMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value);
    },
    removeItem: async (key) => {
      map.delete(key);
    },
  };
}

test('persists stable installation ID, per-account prompt choice, and registration state', async () => {
  const raw = makeMemoryStorage();
  const storage = createPushDeviceStorage(raw);

  const firstId = await storage.getOrCreateInstallationId();
  const secondId = await storage.getOrCreateInstallationId();
  expect(firstId).toBe('3e17c183-38a9-4b5c-b953-000000000999');
  expect(secondId).toBe(firstId);

  expect(await storage.getPromptDecision(1)).toBeNull();
  await storage.setPromptDecision(1, 'dismissed');
  expect(await storage.getPromptDecision(1)).toBe('dismissed');
  expect(await storage.getPromptDecision(2)).toBeNull();

  expect(await storage.getRegistration(1)).toBeNull();
  await storage.saveRegistration(1, {
    installationId: firstId,
    pushToken: 'fcm_saved_token_1234567890',
  });
  expect(await storage.getRegistration(1)).toEqual({
    installationId: firstId,
    pushToken: 'fcm_saved_token_1234567890',
  });

  await raw.setItem('kinetix.push.registered.v1.account.2', '{invalid-json');
  expect(await storage.getRegistration(2)).toBeNull();

  await storage.clearRegistration(1);
  expect(await storage.getRegistration(1)).toBeNull();
});
