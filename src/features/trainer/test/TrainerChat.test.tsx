import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import {
  SubscriptionProvider,
  subscriptionsApi,
  type Subscription,
} from '@/features/subscriptions';
import { LanguageProvider } from '@/i18n/Language';
import { trainerApi } from '../api';
import { TrainerChat } from '../TrainerChat';

jest.mock('expo-crypto', () => ({
  randomUUID: () => '11111111-1111-4111-8111-111111111111',
}));

function makeSub(overrides?: Partial<Subscription>): Subscription {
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
    tour: { status: 'completed', updated_at: '2026-12-21T10:00:00Z' },
    server_time: '2026-12-21T10:00:00Z',
    ...overrides,
  };
}

function renderChat(language: 'en' | 'es' = 'en', subscription?: Subscription) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const content = subscription ? (
    <SubscriptionProvider accountId={1}>
      <TrainerChat accountId={1} />
    </SubscriptionProvider>
  ) : (
    <TrainerChat accountId={1} />
  );
  if (subscription) {
    jest.spyOn(subscriptionsApi, 'get').mockResolvedValue(subscription);
  }
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language={language}>{content}</LanguageProvider>
    </QueryClientProvider>,
  );
}

describe('TrainerChat', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('opens the modal, displays history, and submits a coaching question', async () => {
    jest.spyOn(trainerApi, 'history').mockResolvedValue([
      {
        id: 1,
        question: 'weight_loss',
        language: 'en',
        created_at: '2026-12-21T18:00:00Z',
        answer: {
          assessment: 'You are eating 2279 kcal/day against a 1900 kcal target.',
          solution: 'Lower daily intake to 1900 kcal.',
          data_quality: '30/30 days logged.',
        },
        metrics: { start: '2026-11-22', end: '2026-12-21', food_days_logged: 30 },
      },
    ]);
    const analyzeSpy = jest.spyOn(trainerApi, 'analyze').mockResolvedValue({
      id: 2,
      question: 'muscle_gain',
      language: 'en',
      created_at: '2026-12-21T19:00:00Z',
      answer: {
        assessment: 'Intake and volume are low.',
        solution: 'Train 3-5 times weekly.',
        data_quality: 'Partial day.',
      },
      metrics: { start: '2026-11-22', end: '2026-12-21', food_days_logged: 30 },
    });

    renderChat('en');
    fireEvent.press(screen.getByLabelText('Open Ronnie'));

    expect(
      await screen.findByText('You are eating 2279 kcal/day against a 1900 kcal target.'),
    ).toBeTruthy();
    expect(screen.getByText('Why am I not losing weight?')).toBeTruthy();
    expect(screen.getByText('Why am I not gaining muscle?')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Why am I not gaining muscle?'));
    await waitFor(() =>
      expect(analyzeSpy).toHaveBeenCalledWith(
        'muscle_gain',
        'en',
        '11111111-1111-4111-8111-111111111111',
      ),
    );
  });

  it('shows Spanish copy and handles empty history', async () => {
    jest.spyOn(trainerApi, 'history').mockResolvedValue([]);
    renderChat('es');
    fireEvent.press(screen.getByLabelText('Abrir a Ronnie'));
    expect(await screen.findByText('Tus análisis aparecerán aquí.')).toBeTruthy();
    expect(screen.getByText('¿Por qué no pierdo peso?')).toBeTruthy();
    expect(screen.getByText('¿Por qué no gano músculo?')).toBeTruthy();
  });

  it('gates Free users when free trAIner messages are exhausted and offers upgrade', async () => {
    jest.spyOn(trainerApi, 'history').mockResolvedValue([]);
    const analyzeSpy = jest.spyOn(trainerApi, 'analyze');
    renderChat(
      'en',
      makeSub({
        agent_answers: { unlimited: false, lifetime_limit: 1, used: 1, remaining: 0 },
      }),
    );

    fireEvent.press(screen.getByLabelText('Open Ronnie'));

    expect(await screen.findByTestId('trainer-limit-reached-banner')).toBeTruthy();
    expect(screen.getByTestId('trainer-quota-label').props.children).toBe('0 of 1 free left');
    fireEvent.press(screen.getByLabelText('Why am I not losing the weight I want?'));
    expect(analyzeSpy).not.toHaveBeenCalled();
  });

  it('shows unlimited messages for Premium users', async () => {
    jest.spyOn(trainerApi, 'history').mockResolvedValue([]);
    renderChat(
      'en',
      makeSub({
        plan: 'premium',
        is_premium: true,
        agent_answers: { unlimited: true, lifetime_limit: null, used: 1, remaining: null },
      }),
    );

    fireEvent.press(screen.getByLabelText('Open Ronnie'));

    expect(await screen.findByTestId('trainer-quota-label')).toBeTruthy();
    expect(screen.getByTestId('trainer-quota-label').props.children).toBe('Unlimited messages');
    expect(screen.queryByTestId('trainer-limit-reached-banner')).toBeNull();
  });
});
