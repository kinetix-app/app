import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { LanguageProvider } from '@/i18n/Language';
import { LeaguePenaltyPool } from '../components/LeaguePenaltyPool';
import { penaltyPoolApi } from '../penaltyPoolApi';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('../penaltyPoolApi', () => ({
  ...jest.requireActual('../penaltyPoolApi'),
  penaltyPoolApi: { get: jest.fn(), save: jest.fn() },
}));

const get = jest.mocked(penaltyPoolApi.get);
const save = jest.mocked(penaltyPoolApi.save);
const activePenalty = 'Choose the playlist';
const newPenalty = 'Pick the warm-up';
const current = {
  active_penalties: [activePenalty],
  configured_penalties: [activePenalty],
  takes_effect_at: null,
};
const clients: QueryClient[] = [];

function renderPool(canEdit: boolean, language: 'en' | 'es' = 'en') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language={language}>
        <LeaguePenaltyPool accountId={1} leagueId={9} canEdit={canEdit} timezone="Europe/Paris" />
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.resetAllMocks());
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
});

test('a member retries a failed read and sees the active and next-round pools with no edit action', async () => {
  get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    ...current,
    configured_penalties: [newPenalty],
    takes_effect_at: '2026-11-29T23:00:00Z',
  });
  renderPool(false);
  fireEvent.press(await screen.findByRole('button', { name: 'Retry penalty pool' }));
  expect(await screen.findByText(activePenalty)).toBeTruthy();
  expect(screen.getByText(/^Next round · Nov 30, 2026/)).toBeTruthy();
  expect(screen.getByText(newPenalty)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Edit penalty pool' })).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

test('an administrator validates additions, retains a failed save, and sees the saved next-round pool', async () => {
  get.mockResolvedValue(current);
  save.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    ...current,
    configured_penalties: [activePenalty, newPenalty],
    takes_effect_at: '2026-11-29T23:00:00Z',
  });
  renderPool(true);
  fireEvent.press(await screen.findByRole('button', { name: 'Edit penalty pool' }));
  const input = screen.getByLabelText('New penalty');
  fireEvent.changeText(input, ` ${activePenalty.toUpperCase()} `);
  expect(screen.getByText('This penalty is already in the pool.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add penalty' })).toBeDisabled();
  fireEvent.changeText(input, `  ${newPenalty}  `);
  fireEvent.press(screen.getByRole('button', { name: 'Add penalty' }));
  fireEvent.press(screen.getByRole('button', { name: 'Save penalty pool' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/Could not save the penalty pool/);
  expect(screen.getByRole('button', { name: `Remove penalty: ${newPenalty}` })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Save penalty pool' }));
  expect(await screen.findByRole('button', { name: 'Edit penalty pool' })).toBeTruthy();
  expect(screen.getByText(newPenalty)).toBeTruthy();
  expect(save.mock.calls).toEqual([
    [9, [activePenalty, newPenalty]],
    [9, [activePenalty, newPenalty]],
  ]);
});

test('an administrator can save an empty next-round pool in Spanish', async () => {
  get.mockResolvedValue(current);
  save.mockResolvedValue({
    ...current,
    configured_penalties: [],
    takes_effect_at: '2026-11-29T23:00:00Z',
  });
  renderPool(true, 'es');
  fireEvent.press(await screen.findByRole('button', { name: 'Editar lista de penalizaciones' }));
  fireEvent.press(screen.getByRole('button', { name: `Quitar penalización: ${activePenalty}` }));
  fireEvent.press(screen.getByRole('button', { name: 'Guardar lista de penalizaciones' }));
  expect(
    await screen.findByRole('button', { name: 'Editar lista de penalizaciones' }),
  ).toBeTruthy();
  expect(screen.getByText(activePenalty)).toBeTruthy();
  expect(screen.getByText('Sin penalizaciones en la próxima ronda.')).toBeTruthy();
  expect(save).toHaveBeenCalledWith(9, []);
});
