import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { z } from 'zod/v4';

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const INSTALLATION_KEY = 'kinetix.push.installation.v1';
const promptKey = (accountId: number) => `kinetix.push.prompted.v1.account.${accountId}`;
const registrationKey = (accountId: number) => `kinetix.push.registered.v1.account.${accountId}`;

const registrationRecordSchema = z.object({
  installationId: z.string().min(8).max(64),
  pushToken: z.string().min(16).max(4096),
});

export type StoredPushRegistration = z.infer<typeof registrationRecordSchema>;
export type PromptDecision = 'accepted' | 'dismissed';

export function createPushDeviceStorage(adapter: KeyValueStorage = AsyncStorage) {
  let installationPromise: Promise<string> | null = null;

  return {
    getOrCreateInstallationId: (): Promise<string> => {
      if (!installationPromise) {
        installationPromise = (async () => {
          const existing = await adapter.getItem(INSTALLATION_KEY);
          if (existing && /^[A-Za-z0-9._-]{8,64}$/.test(existing)) {
            return existing;
          }
          const created = randomUUID();
          await adapter.setItem(INSTALLATION_KEY, created);
          return created;
        })().finally(() => {
          installationPromise = null;
        });
      }
      return installationPromise;
    },
    getPromptDecision: async (accountId: number): Promise<PromptDecision | null> => {
      const value = await adapter.getItem(promptKey(accountId));
      return value === 'accepted' || value === 'dismissed' ? value : null;
    },
    setPromptDecision: async (accountId: number, decision: PromptDecision): Promise<void> => {
      await adapter.setItem(promptKey(accountId), decision);
    },
    getRegistration: async (accountId: number): Promise<StoredPushRegistration | null> => {
      const raw = await adapter.getItem(registrationKey(accountId));
      if (!raw) return null;
      try {
        return registrationRecordSchema.parse(JSON.parse(raw));
      } catch {
        return null;
      }
    },
    saveRegistration: async (
      accountId: number,
      registration: StoredPushRegistration,
    ): Promise<void> => {
      await adapter.setItem(
        registrationKey(accountId),
        JSON.stringify(registrationRecordSchema.parse(registration)),
      );
    },
    clearRegistration: async (accountId: number): Promise<void> => {
      await adapter.removeItem(registrationKey(accountId));
    },
  };
}

export const pushDeviceStorage = createPushDeviceStorage();
