import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { Language } from '@/i18n/Language';
import {
  completeWorkoutNotificationAction,
  dismissWorkoutNotification,
  ensureWorkoutNotificationPermission,
  isWorkoutNotificationSupported,
  subscribeWorkoutNotificationSaveSet,
  syncWorkoutNotification,
} from '@/services/notifications/workoutNotification';
import type { SessionDraft } from './sessionDraft';
import { formatNotificationPayload, resolveActiveNotificationView } from './sessionPresentation';

type SyncParams = {
  draft: SessionDraft | null;
  selectedSlotId: string | null;
  lastCompletedSlotId: string | null;
  language: Language;
  pending: boolean;
  saveSet: (slotId: string, setId: string) => Promise<boolean>;
};

export function useWorkoutNotificationSync({
  draft,
  selectedSlotId,
  lastCompletedSlotId,
  language,
  pending,
  saveSet,
}: SyncParams) {
  const permissionAttemptedForSession = useRef<string | null>(null);
  const latestState = useRef<SyncParams>({
    draft,
    selectedSlotId,
    lastCompletedSlotId,
    language,
    pending,
    saveSet,
  });

  const pushLatest = useCallback(async (requestPermissionIfNeeded: boolean) => {
    if (!isWorkoutNotificationSupported()) return;
    const state = latestState.current;
    if (!state.draft) {
      permissionAttemptedForSession.current = null;
      await dismissWorkoutNotification().catch(() => {});
      return;
    }

    if (
      requestPermissionIfNeeded &&
      permissionAttemptedForSession.current !== state.draft.clientId
    ) {
      permissionAttemptedForSession.current = state.draft.clientId;
      const granted = await ensureWorkoutNotificationPermission().catch(() => false);
      if (!granted) return;
    }

    // Re-read after awaiting permission in case the session ended meanwhile.
    const current = latestState.current;
    if (!current.draft) {
      await dismissWorkoutNotification().catch(() => {});
      return;
    }
    const view = resolveActiveNotificationView(
      current.draft,
      current.selectedSlotId,
      current.lastCompletedSlotId,
    );
    const payload = formatNotificationPayload(view, current.language, current.pending);
    await syncWorkoutNotification(payload).catch(() => {});
  }, []);

  useEffect(() => {
    latestState.current = {
      draft,
      selectedSlotId,
      lastCompletedSlotId,
      language,
      pending,
      saveSet,
    };
    void pushLatest(true);
  }, [draft, selectedSlotId, lastCompletedSlotId, language, pending, saveSet, pushLatest]);

  useEffect(() => {
    if (!isWorkoutNotificationSupported()) return;
    const unsubscribeAction = subscribeWorkoutNotificationSaveSet(({ slotId, setId, actionId }) => {
      void (async () => {
        try {
          const saved = await latestState.current.saveSet(slotId, setId);
          // Re-sync explicitly if saveSet bailed out synchronously so native UI leaves saving state.
          if (!saved) {
            await pushLatest(false);
          }
        } finally {
          await completeWorkoutNotificationAction(actionId).catch(() => {});
        }
      })();
    });

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && latestState.current.draft) {
        void pushLatest(false);
      }
    });

    return () => {
      unsubscribeAction();
      appStateSubscription?.remove?.();
      void dismissWorkoutNotification().catch(() => {});
    };
  }, [pushLatest]);
}
