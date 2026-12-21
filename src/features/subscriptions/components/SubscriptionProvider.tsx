import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { subscriptionKey, subscriptionsApi } from '../api';
import { formatPlanDate } from '../format';
import type { FormCheckConsumeResponse, Subscription } from '../schemas';
import { UpgradeSheet } from './UpgradeSheet';

export type UpgradeOptions = {
  onActivated?: () => void;
};

export type SubscriptionController = {
  accountId: number;
  subscription: Subscription | undefined;
  isLoading: boolean;
  isError: boolean;
  mutating: boolean;
  mutationError: string;
  statusNotice: string;
  upgradeOpen: boolean;
  openUpgrade: (options?: UpgradeOptions) => void;
  closeUpgrade: () => void;
  refetch: () => Promise<unknown>;
  activate: () => Promise<Subscription | null>;
  cancel: () => Promise<Subscription | null>;
  restore: () => Promise<Subscription | null>;
  consumeFormCheck: (attemptId: string) => Promise<FormCheckConsumeResponse>;
  setTourStatus: (status: 'completed' | 'dismissed') => Promise<Subscription | null>;
};

const SubscriptionContext = createContext<SubscriptionController | null>(null);

export function useOptionalSubscription() {
  return useContext(SubscriptionContext);
}

export function useSubscription() {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('SubscriptionProvider is missing.');
  return ctx;
}

export function SubscriptionProvider({
  accountId,
  children,
}: React.PropsWithChildren<{ accountId: number }>) {
  const cache = useQueryClient();
  const language = useLanguage();
  const t = getTranslation(language);
  const key = useMemo(() => subscriptionKey(accountId), [accountId]);

  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => subscriptionsApi.get(signal),
    staleTime: 0,
  });

  // Refresh subscription & allowance whenever the app returns to foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void cache.invalidateQueries({ queryKey: key });
      }
    });
    return () => sub.remove();
  }, [cache, key]);

  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const onActivatedRef = useRef<(() => void) | null>(null);

  const openUpgrade = useCallback((options?: UpgradeOptions) => {
    setMutationError('');
    onActivatedRef.current = options?.onActivated ?? null;
    setUpgradeOpen(true);
  }, []);

  const closeUpgrade = useCallback(() => {
    setUpgradeOpen(false);
    setMutationError('');
    onActivatedRef.current = null;
  }, []);

  const activateMutation = useMutation({
    mutationFn: () => subscriptionsApi.activate(),
    retry: false,
    onSuccess: (next) => {
      cache.setQueryData(key, next);
      setMutationError('');
      setStatusNotice(t('subscriptions.noticeActivated'));
      setUpgradeOpen(false);
      const cb = onActivatedRef.current;
      onActivatedRef.current = null;
      cb?.();
    },
    onError: () => {
      setMutationError(t('subscriptions.actionError'));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => subscriptionsApi.cancel(),
    retry: false,
    onSuccess: (next) => {
      cache.setQueryData(key, next);
      setMutationError('');
      const date = formatPlanDate(next.premium_period_ends_at, language) ?? '—';
      setStatusNotice(t('subscriptions.noticeCancelled', { date }));
    },
    onError: () => {
      setMutationError(t('subscriptions.actionError'));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => subscriptionsApi.restore(),
    retry: false,
    onSuccess: (next) => {
      cache.setQueryData(key, next);
      setMutationError('');
      setStatusNotice(t('subscriptions.noticeRestored'));
    },
    onError: () => {
      setMutationError(t('subscriptions.actionError'));
    },
  });

  const consumeFormCheck = useCallback(
    async (attemptId: string): Promise<FormCheckConsumeResponse> => {
      try {
        const result = await subscriptionsApi.consumeFormCheck(attemptId);
        cache.setQueryData(key, result.subscription);
        return result;
      } catch (error) {
        if (error instanceof ApiError && error.status === 402) {
          void cache.invalidateQueries({ queryKey: key });
        }
        throw error;
      }
    },
    [cache, key],
  );

  const setTourStatus = useCallback(
    async (status: 'completed' | 'dismissed'): Promise<Subscription | null> => {
      try {
        const next = await subscriptionsApi.updateTour(status);
        cache.setQueryData(key, next);
        return next;
      } catch {
        return null;
      }
    },
    [cache, key],
  );

  const mutating =
    activateMutation.isPending || cancelMutation.isPending || restoreMutation.isPending;

  const activate = useCallback(async () => {
    try {
      return await activateMutation.mutateAsync();
    } catch {
      return null;
    }
  }, [activateMutation]);

  const cancel = useCallback(async () => {
    try {
      return await cancelMutation.mutateAsync();
    } catch {
      return null;
    }
  }, [cancelMutation]);

  const restore = useCallback(async () => {
    try {
      return await restoreMutation.mutateAsync();
    } catch {
      return null;
    }
  }, [restoreMutation]);

  const refetch = useCallback(() => query.refetch(), [query]);

  const value = useMemo<SubscriptionController>(
    () => ({
      accountId,
      subscription: query.data,
      isLoading: query.isPending,
      isError: query.isError,
      mutating,
      mutationError,
      statusNotice,
      upgradeOpen,
      openUpgrade,
      closeUpgrade,
      refetch,
      activate,
      cancel,
      restore,
      consumeFormCheck,
      setTourStatus,
    }),
    [
      accountId,
      query.data,
      query.isPending,
      query.isError,
      mutating,
      mutationError,
      statusNotice,
      upgradeOpen,
      openUpgrade,
      closeUpgrade,
      refetch,
      activate,
      cancel,
      restore,
      consumeFormCheck,
      setTourStatus,
    ],
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
      <UpgradeSheet
        visible={upgradeOpen}
        subscription={query.data}
        pending={activateMutation.isPending}
        error={mutationError}
        onActivate={() => void activate()}
        onDismiss={closeUpgrade}
      />
    </SubscriptionContext.Provider>
  );
}
