import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import {
  deleteLocalDevicePushToken,
  ensurePushDefaultChannel,
  fetchDevicePushToken,
  getPushPermissionState,
  isAndroidPushSupported,
  isPushFirebaseConfigured,
  openPushNotificationSettings,
  requestPushPermission,
  subscribePushTokenChanges,
  type PushPermissionState,
} from '@/services/notifications/pushNotifications';
import { pushDevicesApi } from '../api';
import { pushDeviceStorage } from '../pushDeviceStorage';
import type { PushDeliverySummary } from '../schemas';
import { PushPermissionModal } from './PushPermissionModal';

export type PushNotificationsController = {
  supported: boolean;
  permission: PushPermissionState;
  registered: boolean;
  firebaseConfigured: boolean;
  pending: boolean;
  testFeedback: string;
  openPrompt: () => void;
  sendTestNotification: () => Promise<PushDeliverySummary | null>;
  unregisterForSignOut: () => Promise<boolean>;
};

const PushNotificationsContext = createContext<PushNotificationsController | null>(null);

export function useOptionalPushNotifications(): PushNotificationsController | null {
  return useContext(PushNotificationsContext);
}

export function usePushNotifications(): PushNotificationsController {
  const value = useContext(PushNotificationsContext);
  if (!value) throw new Error('PushNotificationsProvider is missing.');
  return value;
}

export function PushNotificationsProvider({
  accountId,
  children,
}: React.PropsWithChildren<{ accountId: number }>) {
  const supported = isAndroidPushSupported();
  const language = useLanguage();
  const [permission, setPermission] = useState<PushPermissionState>('denied');
  const [registered, setRegistered] = useState(false);
  const [firebaseConfigured, setFirebaseConfigured] = useState(false);
  const [promptVisible, setPromptVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedbackState, setFeedbackState] = useState<{
    accountId: number;
    message: string;
  } | null>(null);
  const testFeedback = feedbackState?.accountId === accountId ? feedbackState.message : '';
  const alive = useRef(true);
  const signingOut = useRef(false);

  const registerTokenWithBackend = useCallback(
    async (explicitToken?: string) => {
      if (!supported || signingOut.current) return false;
      const configured = await isPushFirebaseConfigured().catch(() => false);
      if (alive.current) setFirebaseConfigured(configured);
      if (!configured && !explicitToken) {
        if (alive.current) setRegistered(false);
        return false;
      }

      const token = explicitToken ?? (await fetchDevicePushToken().catch(() => null));
      if (!token || signingOut.current) {
        if (alive.current) setRegistered(false);
        return false;
      }

      const installationId = await pushDeviceStorage.getOrCreateInstallationId();
      await pushDevicesApi.register(installationId, {
        platform: 'android',
        provider: 'fcm',
        push_token: token,
      });
      await pushDeviceStorage.saveRegistration(accountId, {
        installationId,
        pushToken: token,
      });
      if (alive.current) setRegistered(true);
      return true;
    },
    [accountId, supported],
  );

  const refreshStatusAndSync = useCallback(
    async (allowInitialPrompt: boolean) => {
      if (!supported || signingOut.current) return;
      const currentPermission = await getPushPermissionState().catch(
        (): PushPermissionState => 'denied',
      );
      const configured = await isPushFirebaseConfigured().catch(() => false);
      if (!alive.current || signingOut.current) return;
      setPermission(currentPermission);
      setFirebaseConfigured(configured);

      if (currentPermission === 'granted') {
        await registerTokenWithBackend().catch(() => {
          if (alive.current) setRegistered(false);
        });
        return;
      }

      setRegistered(false);
      if (allowInitialPrompt) {
        const decision = await pushDeviceStorage.getPromptDecision(accountId).catch(() => null);
        if (alive.current && !signingOut.current && decision === null) {
          setPromptVisible(true);
        }
      }
    },
    [accountId, registerTokenWithBackend, supported],
  );

  useEffect(() => {
    alive.current = true;
    signingOut.current = false;
    if (!supported) return;

    void Promise.resolve().then(() => refreshStatusAndSync(true));

    const unsubscribeTokens = subscribePushTokenChanges((nextToken) => {
      void (async () => {
        const state = await getPushPermissionState().catch((): PushPermissionState => 'denied');
        if (state === 'granted' && !signingOut.current) {
          await registerTokenWithBackend(nextToken).catch(() => {});
        }
      })();
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !signingOut.current) {
        void refreshStatusAndSync(false);
      }
    });

    return () => {
      alive.current = false;
      unsubscribeTokens();
      appStateSub?.remove?.();
    };
  }, [accountId, supported, refreshStatusAndSync, registerTokenWithBackend]);

  useEffect(() => {
    if (!supported) return;
    const translate = getTranslation(language);
    void ensurePushDefaultChannel(
      translate('pushNotifications.channelName'),
      translate('pushNotifications.channelDescription'),
    ).catch(() => {});
  }, [language, supported]);

  const handleConfirmEnable = useCallback(async () => {
    if (!supported || pending) return;
    setPending(true);
    try {
      await pushDeviceStorage.setPromptDecision(accountId, 'accepted').catch(() => {});
      const nextPermission = await requestPushPermission();
      if (!alive.current) return;
      setPermission(nextPermission);
      if (nextPermission === 'granted') {
        setPromptVisible(false);
        await registerTokenWithBackend().catch(() => {});
      } else if (nextPermission === 'denied') {
        // User denied the system dialog; close cleanly and never block normal app use.
        setPromptVisible(false);
      }
      // If 'blocked' (NEVER_ASK_AGAIN / disabled in OS settings), keep modal open with "Open settings".
    } finally {
      if (alive.current) setPending(false);
    }
  }, [accountId, pending, registerTokenWithBackend, supported]);

  const handleOpenSettings = useCallback(async () => {
    setPromptVisible(false);
    await openPushNotificationSettings().catch(() => {});
  }, []);

  const handleDismissPrompt = useCallback(async () => {
    setPromptVisible(false);
    await pushDeviceStorage.setPromptDecision(accountId, 'dismissed').catch(() => {});
  }, [accountId]);

  const openPrompt = useCallback(() => {
    if (!supported) return;
    setFeedbackState(null);
    setPromptVisible(true);
  }, [supported]);

  const sendTestNotification = useCallback(async (): Promise<PushDeliverySummary | null> => {
    if (!supported || pending) return null;
    const translate = getTranslation(language);
    setPending(true);
    setFeedbackState(null);
    try {
      const summary = await pushDevicesApi.sendTest();
      if (alive.current) {
        setFeedbackState({
          accountId,
          message:
            summary.delivered > 0
              ? translate('pushNotifications.testSent')
              : translate('pushNotifications.testFailed'),
        });
      }
      return summary;
    } catch {
      if (alive.current) {
        setFeedbackState({ accountId, message: translate('pushNotifications.testFailed') });
      }
      return null;
    } finally {
      if (alive.current) setPending(false);
    }
  }, [accountId, language, pending, supported]);

  const unregisterForSignOut = useCallback(async (): Promise<boolean> => {
    if (!supported) return true;
    signingOut.current = true;
    setPromptVisible(false);
    try {
      const stored = await pushDeviceStorage.getRegistration(accountId).catch(() => null);
      if (stored || registered) {
        const installationId =
          stored?.installationId ?? (await pushDeviceStorage.getOrCreateInstallationId());
        try {
          await pushDevicesApi.unregister(installationId);
        } catch (cause) {
          // Allow sign-out if credentials are already expired/revoked; fail safely on server/network errors.
          if (!(cause instanceof ApiError && (cause.status === 401 || cause.status === 403))) {
            signingOut.current = false;
            return false;
          }
        }
      }
      await deleteLocalDevicePushToken().catch(() => {});
      await pushDeviceStorage.clearRegistration(accountId).catch(() => {});
      if (alive.current) setRegistered(false);
      return true;
    } catch {
      signingOut.current = false;
      return false;
    }
  }, [accountId, registered, supported]);

  const value = useMemo<PushNotificationsController>(
    () => ({
      supported,
      permission,
      registered,
      firebaseConfigured,
      pending,
      testFeedback,
      openPrompt,
      sendTestNotification,
      unregisterForSignOut,
    }),
    [
      supported,
      permission,
      registered,
      firebaseConfigured,
      pending,
      testFeedback,
      openPrompt,
      sendTestNotification,
      unregisterForSignOut,
    ],
  );

  return (
    <PushNotificationsContext.Provider value={value}>
      {children}
      {supported ? (
        <PushPermissionModal
          visible={promptVisible}
          blocked={permission === 'blocked'}
          pending={pending}
          onConfirm={() => void handleConfirmEnable()}
          onOpenSettings={() => void handleOpenSettings()}
          onDismiss={() => void handleDismissPrompt()}
        />
      ) : null}
    </PushNotificationsContext.Provider>
  );
}
