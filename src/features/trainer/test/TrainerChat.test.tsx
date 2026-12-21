import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { LanguageProvider } from '@/i18n/Language';
import { trainerApi } from '../api';
import { TrainerChat } from '../TrainerChat';

jest.mock('expo-crypto', () => ({
  randomUUID: () => '11111111-1111-4111-8111-111111111111',
}));

function renderChat(language: 'en' | 'es' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language={language}>
        <TrainerChat accountId={1} />
      </LanguageProvider>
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
    fireEvent.press(screen.getByLabelText('Open AI trainer'));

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
    fireEvent.press(screen.getByLabelText('Abrir entrenador IA'));
    expect(await screen.findByText('Tus análisis aparecerán aquí.')).toBeTruthy();
    expect(screen.getByText('¿Por qué no pierdo peso?')).toBeTruthy();
    expect(screen.getByText('¿Por qué no gano músculo?')).toBeTruthy();
  });
});
