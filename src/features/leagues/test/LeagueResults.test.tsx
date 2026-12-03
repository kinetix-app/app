import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { leaguesApi } from '../api';
import { buildRouletteSchedule } from '../components/LeaguePenaltyRoulette';
import { LeagueResults } from '../components/LeagueResults';
import { revealPenalty } from '../penaltyDrawApi';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('../api', () => ({ leaguesApi: { pendingResults: jest.fn(), acknowledge: jest.fn() } }));
jest.mock('../penaltyDrawApi', () => ({ revealPenalty: jest.fn() }));
const mockFeedbackTick = jest.fn();
const mockFeedbackReveal = jest.fn();
const mockFeedbackRelease = jest.fn();
jest.mock('../rouletteFeedback', () => ({
  createRouletteFeedback: () => ({
    tick: (...args: unknown[]) => mockFeedbackTick(...args),
    reveal: (...args: unknown[]) => mockFeedbackReveal(...args),
    release: (...args: unknown[]) => mockFeedbackRelease(...args),
  }),
}));
const pending = jest.mocked(leaguesApi.pendingResults);
const acknowledge = jest.mocked(leaguesApi.acknowledge);
const spin = jest.mocked(revealPenalty);
const results = [1, 2].map((id) => ({
  id,
  round_id: id,
  start_at: `2026-11-${id === 1 ? '02' : '09'}T00:00:00Z`,
  end_at: `2026-11-${id === 1 ? '09' : '16'}T00:00:00Z`,
  standings: [
    { user_id: 1, display_name: 'Alice', picture_url: null, score: '0', position: 1 },
    { user_id: 2, display_name: 'Bob', picture_url: null, score: '0', position: 1 },
  ],
  loser_user_ids: [1, 2],
}));
const resultRange = (index: number) => {
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  return `${date.format(new Date(results[index].start_at))} – ${date.format(new Date(results[index].end_at))}`;
};
const clients: QueryClient[] = [];
function makeClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  clients.push(client);
  return client;
}
function setup(accountId = 1, client = makeClient()) {
  return render(
    <QueryClientProvider client={client}>
      <LeagueResults accountId={accountId} leagueId={9} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  jest.restoreAllMocks();
});
beforeEach(() => {
  jest.resetAllMocks();
});

test('displays oldest result without acknowledging, retries failure, then advances', async () => {
  pending.mockResolvedValueOnce(results).mockResolvedValue([results[1]]);
  acknowledge.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  setup();
  expect(await screen.findByText(resultRange(0))).toBeTruthy();
  expect(screen.getByText('Lowest score: Alice, Bob')).toBeTruthy();
  expect(acknowledge).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText(resultRange(0))).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  expect(await screen.findByText(resultRange(1))).toBeTruthy();
  expect(acknowledge).toHaveBeenCalledWith(9, 1);
  await waitFor(() => expect(pending).toHaveBeenCalledTimes(2));
});

test('uses separate account keys and shows a round with no loser', async () => {
  pending.mockResolvedValueOnce([{ ...results[0], loser_user_ids: [] }]).mockResolvedValueOnce([]);
  const client = makeClient();
  const first = setup(1, client);
  expect(await screen.findByText('No losing outcome for this round.')).toBeTruthy();
  first.unmount();
  setup(2, client);
  await waitFor(() =>
    expect(client.getQueryState(['leagues', 2, 9, 'results', 'pending'])?.status).toBe('success'),
  );
  expect(pending).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('Round result')).toBeNull();
  expect(acknowledge).not.toHaveBeenCalled();
});

test('Spin retries revealing the same saved result and removes the action after success', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const penaltyOptions = ['Choose the playlist', 'Pick the warm-up'];
  pending
    .mockResolvedValueOnce([{ ...results[0], penalty_options: penaltyOptions }, results[1]])
    .mockResolvedValue([results[1]]);
  acknowledge.mockResolvedValue(undefined);
  spin.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    selected_index: 1,
    penalty: penaltyOptions[1],
  });
  setup();
  fireEvent.press(await screen.findByRole('button', { name: 'Spin' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/Could not reveal the penalty/);
  expect(screen.queryByText(penaltyOptions[1])).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Spin' }));
  expect(await screen.findByText('Selected penalty')).toBeTruthy();
  expect(screen.getByText(penaltyOptions[1])).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
  expect(spin.mock.calls).toEqual([
    [9, 1],
    [9, 1],
  ]);
  expect(acknowledge).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  expect(await screen.findByText(resultRange(1))).toBeTruthy();
  expect(screen.queryByText('Selected penalty')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
});

test('buildRouletteSchedule decelerates smoothly over several seconds and leads into the selected option', () => {
  const schedule = buildRouletteSchedule(4, 2);
  expect(schedule.length).toBeGreaterThanOrEqual(20);
  const totalDuration = schedule.reduce((sum, step) => sum + step.delayMs, 0);
  expect(totalDuration).toBeGreaterThanOrEqual(3500);
  expect(totalDuration).toBeLessThanOrEqual(5500);
  for (let i = 1; i < schedule.length; i += 1) {
    expect(schedule[i].delayMs).toBeGreaterThanOrEqual(schedule[i - 1].delayMs);
  }
  expect(schedule[schedule.length - 1].delayMs).toBeGreaterThan(schedule[0].delayMs * 5);
  expect((schedule[schedule.length - 1].optionIndex + 1) % 4).toBe(2);
});

test('roulette animates the options and lands on the server choice without a second request', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const penaltyOptions = ['Choose the playlist', 'Pick the warm-up'];
  pending.mockResolvedValue([{ ...results[0], penalty_options: penaltyOptions }]);
  spin.mockResolvedValue({ selected_index: 1, penalty: penaltyOptions[1] });
  setup();
  fireEvent.press(await screen.findByRole('button', { name: 'Spin' }));
  expect(await screen.findByRole('button', { name: 'Spinning…' })).toBeDisabled();
  expect(await screen.findByText('Selected penalty', {}, { timeout: 6000 })).toBeTruthy();
  expect(screen.getByText(penaltyOptions[1])).toBeTruthy();
  expect(spin).toHaveBeenCalledTimes(1);
  expect(mockFeedbackTick).toHaveBeenCalled();
  expect(mockFeedbackTick).toHaveBeenCalledWith(expect.any(Number), true);
  expect(mockFeedbackReveal).toHaveBeenCalledWith(true);
});

test('roulette sound toggle mutes sound feedback when disabled', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const penaltyOptions = ['Choose the playlist', 'Pick the warm-up'];
  pending.mockResolvedValue([{ ...results[0], penalty_options: penaltyOptions }]);
  spin.mockResolvedValue({ selected_index: 0, penalty: penaltyOptions[0] });
  setup();
  fireEvent.press(await screen.findByRole('button', { name: 'Mute roulette sound' }));
  expect(screen.getByRole('button', { name: 'Enable roulette sound' })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Spin' }));
  expect(await screen.findByText('Selected penalty')).toBeTruthy();
  expect(mockFeedbackReveal).toHaveBeenCalledWith(false);
});

test('does not fetch or display results while the league tab is hidden', async () => {
  pending.mockResolvedValue(results);
  const client = makeClient();
  const view = render(
    <QueryClientProvider client={client}>
      <LeagueResults accountId={1} leagueId={9} active={false} />
    </QueryClientProvider>,
  );
  expect(pending).not.toHaveBeenCalled();
  view.rerender(
    <QueryClientProvider client={client}>
      <LeagueResults accountId={1} leagueId={9} active />
    </QueryClientProvider>,
  );
  expect(await screen.findByText(resultRange(0))).toBeTruthy();
  view.rerender(
    <QueryClientProvider client={client}>
      <LeagueResults accountId={1} leagueId={9} active={false} />
    </QueryClientProvider>,
  );
  expect(screen.queryByText('Round result')).toBeNull();
  expect(acknowledge).not.toHaveBeenCalled();
});

test('suggests sharing the penalty after roulette reveal and opens the post composer preselected', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const penaltyOptions = ['Choose the playlist', 'Pick the warm-up'];
  pending.mockResolvedValue([{ ...results[0], penalty_options: penaltyOptions }]);
  acknowledge.mockResolvedValue(undefined);
  spin.mockResolvedValue({ selected_index: 1, penalty: penaltyOptions[1] });
  const onShareResult = jest.fn();
  const client = makeClient();
  render(
    <QueryClientProvider client={client}>
      <LeagueResults accountId={1} leagueId={9} onShareResult={onShareResult} />
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('button', { name: 'Spin' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Share penalty' })).toBeNull();

  fireEvent.press(screen.getByRole('button', { name: 'Spin' }));
  expect(await screen.findByText('Want to share this penalty in a post?')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'Share penalty' }));
  expect(onShareResult).toHaveBeenCalledWith({ leagueId: 9, resultId: 1, mode: 'penalty' });
  await waitFor(() => expect(acknowledge).toHaveBeenCalledWith(9, 1));
});

test('offers Share result directly when a closed round has no penalty options', async () => {
  pending.mockResolvedValue([{ ...results[0], loser_user_ids: [] }]);
  acknowledge.mockResolvedValue(undefined);
  const onShareResult = jest.fn();
  const client = makeClient();
  render(
    <QueryClientProvider client={client}>
      <LeagueResults accountId={1} leagueId={9} onShareResult={onShareResult} />
    </QueryClientProvider>,
  );
  fireEvent.press(await screen.findByRole('button', { name: 'Share result' }));
  expect(onShareResult).toHaveBeenCalledWith({ leagueId: 9, resultId: 1, mode: 'result' });
  await waitFor(() => expect(acknowledge).toHaveBeenCalledWith(9, 1));
});

test('does not show penalty roulette to non-losers and offers Share result directly', async () => {
  const penaltyOptions = ['Choose the playlist', 'Pick the warm-up'];
  pending.mockResolvedValue([
    { ...results[0], loser_user_ids: [2], penalty_options: penaltyOptions },
  ]);
  acknowledge.mockResolvedValue(undefined);
  const onShareResult = jest.fn();
  const client = makeClient();
  render(
    <QueryClientProvider client={client}>
      <LeagueResults accountId={1} leagueId={9} onShareResult={onShareResult} />
    </QueryClientProvider>,
  );
  fireEvent.press(await screen.findByRole('button', { name: 'Share result' }));
  expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
  expect(onShareResult).toHaveBeenCalledWith({ leagueId: 9, resultId: 1, mode: 'result' });
  await waitFor(() => expect(acknowledge).toHaveBeenCalledWith(9, 1));
});
