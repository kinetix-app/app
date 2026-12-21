import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { LanguageProvider } from '@/i18n/Language';
import {
  SubscriptionProvider,
  subscriptionsApi,
  type Subscription,
} from '@/features/subscriptions';
import { ApiError } from '@/services/apiClient';
import type { FormAnalyzer } from '../analyzer';
import { FormCheckFlow } from '../components/FormCheckFlow';
import { FormCheckProvider } from '../components/FormCheckProvider';
import { profileForExercise } from '../profiles';
import type { FormAnalysis, Recording } from '../schemas';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('expo-crypto', () => {
  let seq = 0;
  return { randomUUID: () => `3e17c183-38a9-4b5c-b953-${String(++seq).padStart(12, '0')}` };
});

jest.mock('expo-camera', () => ({
  useCameraPermissions: jest.fn(() => [{ granted: true, canAskAgain: true }, jest.fn()]),
}));

jest.mock('../components/RecordScreen', () => ({
  RecordScreen: ({ onFinish }: { onFinish: (rec: Recording) => void }) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return (
      <Pressable
        testID="mock-finish-recording"
        onPress={() => onFinish({ uri: null, durationSeconds: 4 })}
      >
        <Text>Finish recording</Text>
      </Pressable>
    );
  },
}));

jest.mock('@/features/subscriptions/api', () => {
  const actual = jest.requireActual('@/features/subscriptions/api');
  return {
    ...actual,
    subscriptionsApi: {
      get: jest.fn(),
      activate: jest.fn(),
      cancel: jest.fn(),
      restore: jest.fn(),
      consumeFormCheck: jest.fn(),
      updateTour: jest.fn(),
    },
  };
});

const mockedSubApi = subscriptionsApi as jest.Mocked<typeof subscriptionsApi>;

const squatProfile = profileForExercise('Back squat')!;

const assessedAnalysis: FormAnalysis = {
  profileId: squatProfile.id,
  analyzedAt: '2026-12-21T10:00:00Z',
  durationSeconds: 4,
  status: 'assessed',
  reps: [
    { index: 1, issues: [] },
    { index: 2, issues: [] },
  ],
  score: 92,
};

const unassessableAnalysis: FormAnalysis = {
  profileId: squatProfile.id,
  analyzedAt: '2026-12-21T10:00:00Z',
  durationSeconds: 4,
  status: 'not_assessable',
  reasons: ['wrong_angle'],
};

function makeSub(remaining: number, isPremium = false): Subscription {
  return {
    plan: isPremium ? 'premium' : 'free',
    is_premium: isPremium,
    premium_price_eur: '4.99',
    billing_period_days: 30,
    premium_started_at: isPremium ? '2026-12-21T10:00:00Z' : null,
    premium_period_ends_at: isPremium ? '2027-01-20T10:00:00Z' : null,
    cancel_at_period_end: false,
    form_checks: {
      unlimited: isPremium,
      limit: isPremium ? null : 3,
      used: isPremium ? 0 : 3 - remaining,
      remaining: isPremium ? null : remaining,
      period_started_at: isPremium ? null : '2026-12-21T10:00:00Z',
      resets_at: isPremium ? null : '2027-01-20T10:00:00Z',
    },
    agent_answers: {
      unlimited: isPremium,
      lifetime_limit: isPremium ? null : 1,
      used: 0,
      remaining: isPremium ? null : 1,
    },
    tour: { status: 'completed', updated_at: '2026-12-21T10:00:00Z' },
    server_time: '2026-12-21T10:00:00Z',
  };
}

const activeClients: QueryClient[] = [];

function renderFlow(analyzer: FormAnalyzer) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  activeClients.push(client);
  const storage = {
    load: jest.fn().mockResolvedValue([]),
    save: jest.fn().mockResolvedValue(undefined),
  };
  const files = {
    keep: jest.fn().mockResolvedValue(null),
    discard: jest.fn().mockResolvedValue(undefined),
  };
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language="en">
        <SubscriptionProvider accountId={1}>
          <FormCheckProvider
            accountId={1}
            liveSetIds={new Set(['set-1'])}
            analyzer={analyzer}
            storage={storage}
            files={files}
          >
            <FormCheckFlow
              exerciseName="Back squat"
              profile={squatProfile}
              setId="set-1"
              setNumber={1}
              onClose={jest.fn()}
            />
          </FormCheckProvider>
        </SubscriptionProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

describe('FormCheckFlow metering', () => {
  afterEach(() => {
    for (const client of activeClients.splice(0)) client.clear();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('consumes exactly one credit for a usable result and does not interrupt the last free result', async () => {
    mockedSubApi.get.mockResolvedValue(makeSub(1));
    mockedSubApi.consumeFormCheck.mockResolvedValue({
      recorded: true,
      counted: true,
      subscription: makeSub(0),
    });

    const analyzer: FormAnalyzer = {
      isDemo: false,
      analyze: jest.fn().mockResolvedValue(assessedAnalysis),
    };

    renderFlow(analyzer);
    await waitFor(() => expect(screen.getByTestId('mock-finish-recording')).toBeTruthy());

    fireEvent.press(screen.getByTestId('mock-finish-recording'));

    await waitFor(() => {
      expect(mockedSubApi.consumeFormCheck).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Set analyzed')).toBeTruthy();
    });
    // Last free result is shown without interrupting with an upgrade modal.
    expect(screen.queryByTestId('upgrade-sheet')).toBeNull();
    // Quota bar now reflects 0 of 3 left.
    expect(screen.getByText('0 of 3 free checks left')).toBeTruthy();

    // Closing the last free result opens the subscribe bottom panel automatically.
    fireEvent.press(screen.getByText('Done'));
    await waitFor(() => {
      expect(screen.getByTestId('upgrade-sheet')).toBeTruthy();
    });
  });

  it('does not consume a credit for unassessable results', async () => {
    mockedSubApi.get.mockResolvedValue(makeSub(2));
    const analyzer: FormAnalyzer = {
      isDemo: false,
      analyze: jest.fn().mockResolvedValue(unassessableAnalysis),
    };

    renderFlow(analyzer);
    await waitFor(() => expect(screen.getByTestId('mock-finish-recording')).toBeTruthy());

    fireEvent.press(screen.getByTestId('mock-finish-recording'));

    await waitFor(() => {
      expect(screen.getByText("We couldn't check your form")).toBeTruthy();
    });
    expect(mockedSubApi.consumeFormCheck).not.toHaveBeenCalled();
  });

  it('does not consume a credit when analysis fails', async () => {
    mockedSubApi.get.mockResolvedValue(makeSub(2));
    const analyzer: FormAnalyzer = {
      isDemo: false,
      analyze: jest.fn().mockRejectedValue(new Error('Pose extraction failed')),
    };

    renderFlow(analyzer);
    await waitFor(() => expect(screen.getByTestId('mock-finish-recording')).toBeTruthy());

    fireEvent.press(screen.getByTestId('mock-finish-recording'));

    await waitFor(() => {
      expect(screen.getByText('Try again')).toBeTruthy();
    });
    expect(mockedSubApi.consumeFormCheck).not.toHaveBeenCalled();
  });

  it('reuses the same attempt_id when retrying after a transient consume error and handles 402 upgrade', async () => {
    mockedSubApi.get.mockResolvedValue(makeSub(1));
    mockedSubApi.consumeFormCheck.mockRejectedValueOnce(new ApiError(402)).mockResolvedValueOnce({
      recorded: true,
      counted: false,
      subscription: makeSub(0, true),
    });
    mockedSubApi.activate.mockResolvedValue(makeSub(0, true));

    const analyzer: FormAnalyzer = {
      isDemo: false,
      analyze: jest.fn().mockResolvedValue(assessedAnalysis),
    };

    renderFlow(analyzer);
    await waitFor(() => expect(screen.getByTestId('mock-finish-recording')).toBeTruthy());

    fireEvent.press(screen.getByTestId('mock-finish-recording'));

    await waitFor(() => {
      expect(screen.getByTestId('upgrade-sheet')).toBeTruthy();
    });
    const firstAttemptId = mockedSubApi.consumeFormCheck.mock.calls[0][0];

    fireEvent.press(screen.getByTestId('upgrade-activate-button'));

    await waitFor(() => {
      expect(mockedSubApi.consumeFormCheck).toHaveBeenCalledTimes(2);
      expect(mockedSubApi.consumeFormCheck.mock.calls[1][0]).toBe(firstAttemptId);
      expect(screen.getByText('Set analyzed')).toBeTruthy();
    });
  });
});
