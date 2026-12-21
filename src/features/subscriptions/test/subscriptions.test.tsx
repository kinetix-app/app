import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { LanguageProvider } from '@/i18n/Language';
import { subscriptionsApi } from '../api';
import { FormCheckQuotaBar } from '../components/FormCheckQuotaBar';
import { PlanTierBadge, ProfileSubscriptionCard } from '../components/ProfileSubscriptionCard';
import { SubscriptionProvider } from '../components/SubscriptionProvider';
import type { Subscription } from '../schemas';

jest.mock('../api', () => {
  const actual = jest.requireActual('../api');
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

const mockedApi = subscriptionsApi as jest.Mocked<typeof subscriptionsApi>;

function makeSubscription(overrides: Partial<Subscription> = {}): Subscription {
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
      used: 1,
      remaining: 2,
      period_started_at: '2026-12-01T10:00:00Z',
      resets_at: '2026-12-31T10:00:00Z',
    },
    agent_answers: {
      unlimited: false,
      lifetime_limit: 1,
      used: 0,
      remaining: 1,
    },
    tour: {
      status: 'completed',
      updated_at: '2026-12-01T10:00:00Z',
    },
    server_time: '2026-12-21T10:00:00Z',
    ...overrides,
  };
}

const activeClients: QueryClient[] = [];

function renderWithProviders(
  ui: React.ReactElement,
  { accountId = 1, language = 'en' as 'en' | 'es' } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  activeClients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language={language}>
        <SubscriptionProvider accountId={accountId}>{ui}</SubscriptionProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

describe('Subscriptions & Mock Premium', () => {
  afterEach(() => {
    for (const client of activeClients.splice(0)) client.clear();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows Free badge, remaining checks, reset date and opens Upgrade sheet from Profile and counter', async () => {
    const freeSub = makeSubscription({ premium_price_eur: '7.50' });
    mockedApi.get.mockResolvedValue(freeSub);
    mockedApi.activate.mockResolvedValue(
      makeSubscription({
        plan: 'premium',
        is_premium: true,
        premium_price_eur: '7.50',
        premium_started_at: '2026-12-21T10:00:00Z',
        premium_period_ends_at: '2027-01-20T10:00:00Z',
        form_checks: {
          unlimited: true,
          limit: null,
          used: 0,
          remaining: null,
          period_started_at: null,
          resets_at: null,
        },
      }),
    );

    renderWithProviders(
      <>
        <PlanTierBadge />
        <ProfileSubscriptionCard />
        <FormCheckQuotaBar />
      </>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Free').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText('2 of 3 free checks left')).toBeTruthy();
    expect(screen.getByTestId('profile-trainer-quota')).toBeTruthy();
    expect(screen.getByText('Ronnie messages')).toBeTruthy();
    expect(screen.getByText('of 1 left')).toBeTruthy();

    // Upgrade path 2: tapping remaining-checks counter opens Upgrade sheet with server-configured price
    fireEvent.press(screen.getByTestId('form-check-quota-bar'));
    await waitFor(() => {
      expect(screen.getByTestId('upgrade-sheet')).toBeTruthy();
    });
    expect(screen.getByText('€7.50 every 30 days')).toBeTruthy();
    expect(screen.getByText("Mock subscription · You won't be charged")).toBeTruthy();

    // Dismiss sheet
    fireEvent.press(screen.getByTestId('upgrade-dismiss-button'));
    await waitFor(() => {
      expect(screen.queryByTestId('upgrade-sheet')).toBeNull();
    });

    // Upgrade path 1: Profile upgrade button -> one-tap activate
    fireEvent.press(screen.getByTestId('profile-upgrade-button'));
    await waitFor(() => {
      expect(screen.getByTestId('upgrade-sheet')).toBeTruthy();
    });
    fireEvent.press(screen.getByTestId('upgrade-activate-button'));

    await waitFor(() => {
      expect(mockedApi.activate).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Unlimited')).toBeTruthy();
      expect(screen.getByText('Unlimited messages')).toBeTruthy();
      expect(screen.getByText('Unlimited AI form checks')).toBeTruthy();
    });
  });

  it('supports cancelling renewal and restoring renewal before expiry', async () => {
    const activePremium = makeSubscription({
      plan: 'premium',
      is_premium: true,
      premium_started_at: '2026-12-21T10:00:00Z',
      premium_period_ends_at: '2027-01-20T10:00:00Z',
      cancel_at_period_end: false,
      form_checks: {
        unlimited: true,
        limit: null,
        used: 0,
        remaining: null,
        period_started_at: null,
        resets_at: null,
      },
    });
    const cancelledPremium = { ...activePremium, cancel_at_period_end: true };
    mockedApi.get.mockResolvedValue(activePremium);
    mockedApi.cancel.mockResolvedValue(cancelledPremium);
    mockedApi.restore.mockResolvedValue(activePremium);

    renderWithProviders(<ProfileSubscriptionCard />);

    await waitFor(() => {
      expect(screen.getByTestId('profile-cancel-renewal-button')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('profile-cancel-renewal-button'));
    await waitFor(() => {
      expect(mockedApi.cancel).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('profile-restore-renewal-button')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('profile-restore-renewal-button'));
    await waitFor(() => {
      expect(mockedApi.restore).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('profile-cancel-renewal-button')).toBeTruthy();
    });
  });

  it('renders Spanish translations and post-expiry reset wording when resets_at is null', async () => {
    mockedApi.get.mockResolvedValue(
      makeSubscription({
        form_checks: {
          unlimited: false,
          limit: 3,
          used: 0,
          remaining: 3,
          period_started_at: null,
          resets_at: null,
        },
      }),
    );

    renderWithProviders(<ProfileSubscriptionCard />, { language: 'es' });

    await waitFor(() => {
      expect(screen.getByText('Gratis')).toBeTruthy();
      expect(screen.getByText(/Se reinicia 30 días tras tu primer resultado/)).toBeTruthy();
    });
  });

  it('shows error state with retry and zero-free-checks copy', async () => {
    mockedApi.get.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(
      makeSubscription({
        form_checks: {
          unlimited: false,
          limit: 0,
          used: 0,
          remaining: 0,
          period_started_at: null,
          resets_at: null,
        },
      }),
    );

    renderWithProviders(
      <>
        <ProfileSubscriptionCard />
        <FormCheckQuotaBar />
      </>,
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load your plan status.')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('Retry'));

    await waitFor(() => {
      expect(screen.getAllByText('No free checks included').length).toBeGreaterThanOrEqual(1);
    });
  });
});
