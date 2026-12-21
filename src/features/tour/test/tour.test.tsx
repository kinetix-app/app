import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Pressable, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LanguageProvider } from '@/i18n/Language';
import {
  SubscriptionProvider,
  subscriptionsApi,
  type Subscription,
} from '@/features/subscriptions';
import {
  PracticeFriendsScreen,
  PracticeJamsScreen,
  PracticeLeagueScreen,
  PracticeResultScreen,
  PracticeTrainerScreen,
  PracticeWorkoutScreen,
  TourOverlay,
  TourProvider,
  TourTarget,
  useTour,
  WelcomeTourModal,
} from '../index';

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

function makeSub(tourStatus: 'pending' | 'completed' | 'dismissed'): Subscription {
  return {
    plan: 'free',
    is_premium: false,
    premium_price_eur: '4.99',
    billing_period_days: 30,
    premium_started_at: null,
    premium_period_ends_at: null,
    cancel_at_period_end: false,
    form_checks: {
      unlimited: false,
      limit: 3,
      used: 0,
      remaining: 3,
      period_started_at: '2026-12-21T10:00:00Z',
      resets_at: '2027-01-20T10:00:00Z',
    },
    agent_answers: {
      unlimited: false,
      lifetime_limit: 1,
      used: 0,
      remaining: 1,
    },
    tour: {
      status: tourStatus,
      updated_at: tourStatus === 'pending' ? null : '2026-12-21T10:00:00Z',
    },
    server_time: '2026-12-21T10:00:00Z',
  };
}

function TourHarness({
  populatedFeed = false,
  onRealWorkoutStart = jest.fn(),
}: {
  populatedFeed?: boolean;
  onRealWorkoutStart?: () => void;
}) {
  const tour = useTour();
  React.useEffect(() => {
    tour.setFeedHasFindFriendsButton(!populatedFeed);
  }, [tour, populatedFeed]);

  return (
    <>
      {tour.practiceView === 'workout' ? <PracticeWorkoutScreen /> : null}
      {tour.practiceView === 'result' ? <PracticeResultScreen /> : null}
      {tour.practiceView === 'trainer' ? <PracticeTrainerScreen /> : null}
      {tour.practiceView === 'friends' ? <PracticeFriendsScreen /> : null}
      {tour.practiceView === 'jams' ? <PracticeJamsScreen /> : null}
      {tour.practiceView === 'league' ? <PracticeLeagueScreen /> : null}

      <TourTarget id="plus">
        <Pressable
          testID="target-plus"
          onPress={() => {
            if (!tour.handleTargetPress('plus')) onRealWorkoutStart();
          }}
        >
          <Text>Start workout</Text>
        </Pressable>
      </TourTarget>

      <TourTarget id="trainer">
        <Pressable testID="target-trainer" onPress={() => tour.handleTargetPress('trainer')}>
          <Text>trAIner</Text>
        </Pressable>
      </TourTarget>

      {!populatedFeed ? (
        <TourTarget id="friends">
          <Pressable testID="target-friends" onPress={() => tour.handleTargetPress('friends')}>
            <Text>Find friends</Text>
          </Pressable>
        </TourTarget>
      ) : (
        <TourTarget id="profile">
          <Pressable testID="target-profile" onPress={() => tour.handleTargetPress('profile')}>
            <Text>Profile</Text>
          </Pressable>
        </TourTarget>
      )}

      <TourTarget id="workout">
        <Pressable testID="target-workout" onPress={() => tour.handleTargetPress('workout')}>
          <Text>Workout</Text>
        </Pressable>
      </TourTarget>

      <TourTarget id="jams">
        <Pressable testID="target-jams" onPress={() => tour.handleTargetPress('jams')}>
          <Text>Jams</Text>
        </Pressable>
      </TourTarget>

      <TourTarget id="league">
        <Pressable testID="target-league" onPress={() => tour.handleTargetPress('league')}>
          <Text>League</Text>
        </Pressable>
      </TourTarget>

      <Pressable testID="replay-tour-trigger" onPress={() => tour.startWelcome(true)}>
        <Text>Replay tour</Text>
      </Pressable>

      <WelcomeTourModal />
      <TourOverlay />
    </>
  );
}

const activeClients: QueryClient[] = [];

function renderTour({
  tourStatus = 'pending' as 'pending' | 'completed' | 'dismissed',
  canAutoOffer = true,
  populatedFeed = false,
  onRealWorkoutStart = jest.fn(),
} = {}) {
  mockedSubApi.get.mockResolvedValue(makeSub(tourStatus));
  mockedSubApi.updateTour.mockImplementation(async (status) => makeSub(status));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  activeClients.push(client);
  const onNavigateTab = jest.fn();
  const utils = render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 44, left: 0, right: 0, bottom: 34 },
      }}
    >
      <QueryClientProvider client={client}>
        <LanguageProvider language="en">
          <SubscriptionProvider accountId={1}>
            <TourProvider canAutoOffer={canAutoOffer} onNavigateTab={onNavigateTab}>
              <TourHarness populatedFeed={populatedFeed} onRealWorkoutStart={onRealWorkoutStart} />
            </TourProvider>
          </SubscriptionProvider>
        </LanguageProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  return { ...utils, onNavigateTab, onRealWorkoutStart };
}

describe('First-run product tour', () => {
  afterEach(() => {
    for (const client of activeClients.splice(0)) client.clear();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('offers welcome modal on first Feed visit and completes all 8 steps without side effects', async () => {
    const onRealWorkoutStart = jest.fn();
    renderTour({ tourStatus: 'pending', canAutoOffer: true, onRealWorkoutStart });

    await waitFor(() => {
      expect(screen.getByTestId('tour-welcome-modal')).toBeTruthy();
    });

    // Start tour -> Step 1 (+)
    fireEvent.press(screen.getByTestId('tour-start-button'));
    await waitFor(() => expect(screen.getByText('Tour 1 / 8')).toBeTruthy());

    // Tap + -> Step 2 (Practice workout, never starts real workout)
    fireEvent.press(screen.getByTestId('target-plus'));
    expect(onRealWorkoutStart).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByTestId('tour-practice-workout')).toBeTruthy();
      expect(screen.getByText('Tour 2 / 8')).toBeTruthy();
    });

    // Tap Record set 1 -> Sample rep-by-rep result (never consumes allowance)
    fireEvent.press(screen.getByTestId('tour-record-set-button'));
    await waitFor(() => {
      expect(screen.getByTestId('tour-practice-result')).toBeTruthy();
      expect(screen.getByText('Set analyzed')).toBeTruthy();
    });
    expect(mockedSubApi.consumeFormCheck).not.toHaveBeenCalled();

    // Continue -> Step 3 (trAIner bubble on Home)
    fireEvent.press(screen.getByTestId('tour-continue-from-result-button'));
    await waitFor(() => expect(screen.getByText('Tour 3 / 8')).toBeTruthy());

    // Tap trAIner -> Practice trAIner preview
    fireEvent.press(screen.getByTestId('target-trainer'));
    await waitFor(() => {
      expect(screen.getByTestId('tour-practice-trainer')).toBeTruthy();
    });

    // Continue -> Step 4 (Find friends)
    fireEvent.press(screen.getByTestId('tour-continue-from-trainer-button'));
    await waitFor(() => expect(screen.getByText('Tour 4 / 8')).toBeTruthy());

    // Tap Find friends -> Step 5 (Practice Friends -> Workout tab)
    fireEvent.press(screen.getByTestId('target-friends'));
    await waitFor(() => {
      expect(screen.getByTestId('tour-practice-friends')).toBeTruthy();
      expect(screen.getByText('Tour 5 / 8')).toBeTruthy();
    });

    // Back button returns to Step 4
    fireEvent.press(screen.getByTestId('tour-back-button'));
    await waitFor(() => expect(screen.getByText('Tour 4 / 8')).toBeTruthy());
    fireEvent.press(screen.getByTestId('target-friends'));
    await waitFor(() => expect(screen.getByText('Tour 5 / 8')).toBeTruthy());

    // Tap Workout -> Step 6 (Jams)
    fireEvent.press(screen.getByTestId('target-workout'));
    await waitFor(() => expect(screen.getByText('Tour 6 / 8')).toBeTruthy());

    // Tap Jams -> Step 7 (Practice Jams -> League tab)
    fireEvent.press(screen.getByTestId('target-jams'));
    await waitFor(() => {
      expect(screen.getByTestId('tour-practice-jams')).toBeTruthy();
      expect(screen.getByText('Tour 7 / 8')).toBeTruthy();
    });

    // Tap League -> Step 8 (Practice League -> Finish tour)
    fireEvent.press(screen.getByTestId('target-league'));
    await waitFor(() => {
      expect(screen.getByTestId('tour-practice-league')).toBeTruthy();
      expect(screen.getByText('Tour 8 / 8')).toBeTruthy();
    });

    // Tap Finish tour -> persists completed
    fireEvent.press(screen.getByTestId('tour-finish-button'));
    await waitFor(() => {
      expect(mockedSubApi.updateTour).toHaveBeenCalledWith('completed');
      expect(screen.queryByTestId('tour-overlay')).toBeNull();
    });
  });

  it('does not interrupt when canAutoOffer is false (pending invitation or active workout)', async () => {
    renderTour({ tourStatus: 'pending', canAutoOffer: false });
    await waitFor(() => expect(mockedSubApi.get).toHaveBeenCalled());
    expect(screen.queryByTestId('tour-welcome-modal')).toBeNull();
  });

  it('persists dismissal when skipped on first run and does not auto-offer on repeat login', async () => {
    renderTour({ tourStatus: 'pending', canAutoOffer: true });
    await waitFor(() => expect(screen.getByTestId('tour-welcome-modal')).toBeTruthy());

    fireEvent.press(screen.getByTestId('tour-welcome-skip-button'));
    await waitFor(() => {
      expect(mockedSubApi.updateTour).toHaveBeenCalledWith('dismissed');
      expect(screen.queryByTestId('tour-welcome-modal')).toBeNull();
    });
  });

  it('handles populated feeds by highlighting Profile and supports Replay without re-persisting dismissed', async () => {
    renderTour({ tourStatus: 'completed', canAutoOffer: true, populatedFeed: true });
    await waitFor(() => expect(mockedSubApi.get).toHaveBeenCalled());
    expect(screen.queryByTestId('tour-welcome-modal')).toBeNull();

    // Replay from Profile
    fireEvent.press(screen.getByTestId('replay-tour-trigger'));
    await waitFor(() => expect(screen.getByTestId('tour-welcome-modal')).toBeTruthy());

    fireEvent.press(screen.getByTestId('tour-start-button'));
    fireEvent.press(screen.getByTestId('target-plus'));
    fireEvent.press(screen.getByTestId('tour-record-set-button'));
    fireEvent.press(screen.getByTestId('tour-continue-from-result-button'));
    fireEvent.press(screen.getByTestId('target-trainer'));
    fireEvent.press(screen.getByTestId('tour-continue-from-trainer-button'));

    await waitFor(() => {
      expect(screen.getByText(/Tap Profile to find friends/)).toBeTruthy();
    });
    fireEvent.press(screen.getByTestId('target-profile'));
    await waitFor(() => expect(screen.getByTestId('tour-practice-friends')).toBeTruthy());

    // Skip during replay does NOT overwrite completed status with dismissed
    fireEvent.press(screen.getByTestId('tour-skip-button'));
    await waitFor(() => expect(screen.queryByTestId('tour-overlay')).toBeNull());
    expect(mockedSubApi.updateTour).not.toHaveBeenCalled();
  });

  it('supports stepping backwards across tour stages', async () => {
    renderTour({ tourStatus: 'pending', canAutoOffer: true });
    await waitFor(() => expect(screen.getByTestId('tour-welcome-modal')).toBeTruthy());

    fireEvent.press(screen.getByTestId('tour-start-button'));
    fireEvent.press(screen.getByTestId('target-plus'));
    await waitFor(() => expect(screen.getByText('Tour 2 / 8')).toBeTruthy());
    fireEvent.press(screen.getByTestId('tour-back-button'));
    await waitFor(() => expect(screen.getByText('Tour 1 / 8')).toBeTruthy());

    fireEvent.press(screen.getByTestId('target-plus'));
    fireEvent.press(screen.getByTestId('tour-record-set-button'));
    fireEvent.press(screen.getByTestId('tour-continue-from-result-button'));
    await waitFor(() => expect(screen.getByText('Tour 3 / 8')).toBeTruthy());
    fireEvent.press(screen.getByTestId('target-trainer'));
    fireEvent.press(screen.getByTestId('tour-continue-from-trainer-button'));
    fireEvent.press(screen.getByTestId('target-friends'));
    fireEvent.press(screen.getByTestId('target-workout'));
    await waitFor(() => expect(screen.getByText('Tour 6 / 8')).toBeTruthy());
    fireEvent.press(screen.getByTestId('tour-back-button'));
    await waitFor(() => expect(screen.getByText('Tour 5 / 8')).toBeTruthy());

    fireEvent.press(screen.getByTestId('target-workout'));
    fireEvent.press(screen.getByTestId('target-jams'));
    await waitFor(() => expect(screen.getByText('Tour 7 / 8')).toBeTruthy());
    fireEvent.press(screen.getByTestId('tour-back-button'));
    await waitFor(() => expect(screen.getByText('Tour 6 / 8')).toBeTruthy());

    fireEvent.press(screen.getByTestId('target-jams'));
    fireEvent.press(screen.getByTestId('target-league'));
    await waitFor(() => expect(screen.getByText('Tour 8 / 8')).toBeTruthy());
    fireEvent.press(screen.getByTestId('tour-back-button'));
    await waitFor(() => expect(screen.getByText('Tour 7 / 8')).toBeTruthy());
  });
});
