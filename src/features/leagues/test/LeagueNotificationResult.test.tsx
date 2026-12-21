import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { LanguageProvider } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { leaguesApi } from '../api';
import { LeagueNotificationResult } from '../components/LeagueNotificationResult';

function renderWithProviders(ui: React.ReactElement, language: 'en' | 'es' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language={language}>{ui}</LanguageProvider>
    </QueryClientProvider>,
  );
}

describe('LeagueNotificationResult', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders round standings and triggers back navigation', async () => {
    jest.spyOn(leaguesApi, 'notifiedResult').mockResolvedValue({
      league_name: 'Morning Crew',
      start_at: '2026-12-01T00:00:00Z',
      end_at: '2026-12-07T23:59:59Z',
      penalty: null,
      standings: [
        { user_id: 1, display_name: 'Alice', picture_url: null, score: '340', position: 1 },
        { user_id: 2, display_name: null, picture_url: null, score: '210', position: 2 },
      ],
    });
    const onBack = jest.fn();
    renderWithProviders(
      <LeagueNotificationResult accountId={1} resultId={12} penalty={false} onBack={onBack} />,
    );

    expect(await screen.findByText('Morning Crew')).toBeTruthy();
    expect(screen.getByText('Round results')).toBeTruthy();
    expect(screen.getByText('1. Alice')).toBeTruthy();
    expect(screen.getByText('340')).toBeTruthy();
    expect(screen.getByText('2. —')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Back to notifications'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('renders assigned penalty in Spanish', async () => {
    jest.spyOn(leaguesApi, 'notifiedResult').mockResolvedValue({
      league_name: 'Liga Pro',
      start_at: '2026-12-08T00:00:00Z',
      end_at: '2026-12-14T23:59:59Z',
      penalty: '50 burpees',
      standings: [],
    });
    renderWithProviders(
      <LeagueNotificationResult accountId={1} resultId={15} penalty onBack={jest.fn()} />,
      'es',
    );

    expect(await screen.findByText('50 burpees')).toBeTruthy();
    expect(screen.getByText('Penalización asignada')).toBeTruthy();
  });

  it('shows unavailable message on 404 without retry', async () => {
    jest.spyOn(leaguesApi, 'notifiedResult').mockRejectedValue(new ApiError(404));
    renderWithProviders(
      <LeagueNotificationResult accountId={1} resultId={99} penalty={false} onBack={jest.fn()} />,
    );

    expect(await screen.findByText('This result is no longer available.')).toBeTruthy();
    expect(screen.queryByText('Retry')).toBeNull();
  });

  it('shows retry on transient error and refetches', async () => {
    const spy = jest
      .spyOn(leaguesApi, 'notifiedResult')
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        league_name: 'Recovered League',
        start_at: '2026-12-01T00:00:00Z',
        end_at: '2026-12-07T23:59:59Z',
        penalty: null,
        standings: [],
      });
    renderWithProviders(
      <LeagueNotificationResult accountId={1} resultId={12} penalty={false} onBack={jest.fn()} />,
    );

    expect(await screen.findByText('Could not load the result.')).toBeTruthy();
    fireEvent.press(screen.getByText('Retry'));
    expect(await screen.findByText('Recovered League')).toBeTruthy();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
