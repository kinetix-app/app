import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { LanguageProvider, type Language } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { exampleExercise } from '@/features/training/test/fixtures';
import { jamsApi } from '../api';
import { JamPanels, type JamView } from '../components/JamPanels';
import type { JamDetail } from '../schemas';
import { clearJamLink, pendingJamLink, rememberJamLink, subscribeJamLink } from '../pendingLink';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/features/friends/api', () => ({
  ...jest.requireActual('@/features/friends/api'),
  friendsApi: { picture: jest.fn() },
}));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  jamLinkUrl: (token: string) => `kinetix://jam/${token}`,
  jamsApi: {
    incomingDirectInvitations: jest.fn().mockResolvedValue([]),
    list: jest.fn(),
    detail: jest.fn(),
    progress: jest.fn(),
    create: jest.fn(),
    link: jest.fn(),
    end: jest.fn(),
    workout: jest.fn(),
    preview: jest.fn(),
    join: jest.fn(),
  },
}));

const alice = { id: 1, display_name: 'Alice', has_picture: false };
const bob = { id: 2, display_name: 'Bob', has_picture: false };

function makeJam(overrides: Partial<JamDetail> = {}): JamDetail {
  return {
    id: 7,
    title: 'Leg day',
    creator: alice,
    created_at: '2026-12-03T10:00:00Z',
    expires_at: '2026-12-04T10:00:00Z',
    ended_at: null,
    is_open: true,
    is_creator: true,
    participant_count: 2,
    participants: [
      { person: alice, joined_at: '2026-12-03T10:00:00Z', finished: false },
      { person: bob, joined_at: '2026-12-03T10:05:00Z', finished: true },
    ],
    my_session_id: null,
    ...overrides,
  };
}

const template = {
  title: 'Leg day',
  exercises: [
    {
      exercise: exampleExercise,
      sets: [
        { set_number: 1, reps: 8, weight_kg: '60.00', duration_seconds: null, distance_km: null },
      ],
    },
  ],
  skipped_exercises: [],
  unsaved_custom_exercises: [],
};

const clients: QueryClient[] = [];
const start = jest.fn();
const resume = jest.fn();

function Panels({
  initial,
  activeDraft = false,
}: Readonly<{ initial: JamView; activeDraft?: boolean }>) {
  const [view, setView] = React.useState<JamView | null>(initial);
  if (!view) return null;
  return (
    <JamPanels
      accountId={1}
      view={view}
      active
      workoutActions={{ activeDraft, available: true, start, resume }}
      onChange={setView}
    />
  );
}

function renderPanels(
  initial: JamView,
  options: Readonly<{ activeDraft?: boolean; language?: Language }> = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <LanguageProvider language={options.language ?? 'en'}>
      <QueryClientProvider client={client}>
        <Panels initial={initial} activeDraft={options.activeDraft} />
      </QueryClientProvider>
    </LanguageProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(jamsApi.detail).mockResolvedValue(makeJam());
  jest.mocked(jamsApi.list).mockResolvedValue({ items: [makeJam()] });
  jest.mocked(jamsApi.progress).mockResolvedValue({
    participants: [
      { person: alice, status: 'joined', exercises: [] },
      {
        person: bob,
        status: 'training',
        exercises: [
          {
            exercise_id: 3,
            name: 'Squat',
            image_url: null,
            sets: [
              {
                set_number: 1,
                reps: 8,
                weight_kg: '60.00',
                duration_seconds: null,
                distance_km: null,
              },
              {
                set_number: 2,
                reps: 6,
                weight_kg: '70.00',
                duration_seconds: null,
                distance_km: null,
              },
            ],
          },
        ],
      },
    ],
  });
  start.mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  clearJamLink();
});

test('the creator shares the new link and starts the Jam workout tagged with the Jam', async () => {
  jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
  jest.mocked(jamsApi.workout).mockResolvedValue(template);
  renderPanels({ kind: 'detail', id: 7, link: 'kinetix://jam/abc' });
  expect(await screen.findByRole('header', { name: 'Leg day' })).toBeTruthy();
  expect(screen.getByText('kinetix://jam/abc')).toBeTruthy();
  expect(screen.getByText('2 participants')).toBeTruthy();
  expect(await screen.findByText('Training now')).toBeTruthy();
  expect(screen.getByText('Joined')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Copy Jam link'));
  expect(await screen.findByText('Link copied')).toBeTruthy();
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('kinetix://jam/abc');

  fireEvent.press(screen.getByRole('button', { name: 'Start workout' }));
  await waitFor(() => expect(start).toHaveBeenCalledWith({ ...template, jamId: 7 }));
  expect(jamsApi.workout).toHaveBeenCalledWith(7);
});

test('skipped exercises are confirmed before starting', async () => {
  jest
    .mocked(jamsApi.workout)
    .mockResolvedValue({ ...template, skipped_exercises: ["Alice's move"] });
  renderPanels({ kind: 'detail', id: 7 });
  fireEvent.press(await screen.findByRole('button', { name: 'Start workout' }));
  expect(
    await screen.findByText(
      "These exercises are not available to you and will be skipped: Alice's move.",
    ),
  ).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Start available exercises' }));
  await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  expect(jamsApi.workout).toHaveBeenCalledTimes(1);
});

test('with an active workout the Jam offers to resume it instead of starting', async () => {
  renderPanels({ kind: 'detail', id: 7 }, { activeDraft: true });
  fireEvent.press(await screen.findByRole('button', { name: 'Resume active workout' }));
  expect(resume).toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull();
});

test('without a fresh link the creator can get one, and ending the Jam asks first', async () => {
  jest.mocked(jamsApi.link).mockResolvedValue({ token: 'xyz', expires_at: '2026-12-04T10:00:00Z' });
  jest
    .mocked(jamsApi.end)
    .mockResolvedValue(
      makeJam({ is_open: false, ended_at: '2026-12-03T11:00:00Z', ended_by: alice }),
    );
  renderPanels({ kind: 'detail', id: 7 });
  fireEvent.press(await screen.findByRole('button', { name: 'Get a link' }));
  expect(await screen.findByText('kinetix://jam/xyz')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'End Jam for everyone' }));
  expect(screen.getByText(/This ends the Jam for all participants/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Keep Jam open' }));
  expect(jamsApi.end).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'End Jam for everyone' }));
  fireEvent.press(screen.getAllByRole('button', { name: 'End Jam for everyone' }).at(-1)!);
  expect(await screen.findByText(/Ended by Alice/)).toBeTruthy();
  expect(screen.queryByText('kinetix://jam/xyz')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull();
});

test('a participant sees no sharing controls and their finished workout', async () => {
  jest.mocked(jamsApi.detail).mockResolvedValue(makeJam({ is_creator: false, my_session_id: 9 }));
  renderPanels({ kind: 'detail', id: 7 });
  expect(await screen.findByText("You finished this Jam's workout.")).toBeTruthy();
  expect(screen.queryByText('Invite friends')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull();
});

test('a participant who did not create the Jam can end it for everyone', async () => {
  // Kinetix-043: the global end is told apart from finishing one's own workout.
  jest.mocked(jamsApi.detail).mockResolvedValue(makeJam({ is_creator: false }));
  jest.mocked(jamsApi.end).mockResolvedValue(
    makeJam({
      is_creator: false,
      is_open: false,
      ended_at: '2026-12-03T11:00:00Z',
      ended_by: bob,
    }),
  );
  renderPanels({ kind: 'detail', id: 7 });
  expect(await screen.findByRole('button', { name: 'Start workout' })).toBeTruthy();
  expect(
    screen.getByText('To stop only your own training, finish your workout instead.'),
  ).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'End Jam for everyone' }));
  expect(
    screen.getByText(/Anyone still training keeps their workout and can finish it/),
  ).toBeTruthy();
  fireEvent.press(screen.getAllByRole('button', { name: 'End Jam for everyone' }).at(-1)!);
  await waitFor(() => expect(jamsApi.end).toHaveBeenCalledWith(7));
  expect(await screen.findByText(/Ended by Bob/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'End Jam for everyone' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull();
});

test('opening a link previews the Jam and joining opens it without starting a workout', async () => {
  jest.mocked(jamsApi.preview).mockResolvedValue({
    jam_id: 7,
    title: 'Leg day',
    creator: alice,
    participant_count: 1,
    expires_at: '2026-12-04T10:00:00Z',
    already_joined: false,
  });
  jest
    .mocked(jamsApi.join)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(makeJam({ is_creator: false }));
  renderPanels({ kind: 'invite', token: 'abc' });
  expect(await screen.findByText('Alice invited you')).toBeTruthy();
  expect(screen.getByText(/1 participant/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Join Jam' }));
  expect(await screen.findByText(/Something went wrong/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Join Jam' }));
  expect(await screen.findByRole('header', { name: 'Leg day' })).toBeTruthy();
  expect(jamsApi.join).toHaveBeenLastCalledWith('abc');
  expect(start).not.toHaveBeenCalled();
});

test.each([
  [403, 'Only friends of the person who created this Jam can join.'],
  [410, 'This Jam has ended.'],
  [404, 'This Jam link is not valid or the Jam is no longer available.'],
])('a %s link explains why it cannot be joined', async (status, message) => {
  jest.mocked(jamsApi.preview).mockRejectedValue(new ApiError(status));
  renderPanels({ kind: 'invite', token: 'abc' });
  expect(await screen.findByText(message)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Join Jam' })).toBeNull();
});

test('the Jams list opens a Jam and is localized in Spanish', async () => {
  renderPanels({ kind: 'list' }, { language: 'es' });
  fireEvent.press(await screen.findByRole('button', { name: 'Leg day' }));
  expect(await screen.findByText('Invitar amigos')).toBeTruthy();
  expect(screen.getByText('2 participantes')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Volver a Jams'));
  expect(await screen.findByRole('header', { name: 'Jams' })).toBeTruthy();
});

test('a remembered link is announced once and cleared after use', () => {
  const listener = jest.fn();
  const unsubscribe = subscribeJamLink(listener);
  rememberJamLink('abc');
  rememberJamLink('abc');
  expect(pendingJamLink()).toBe('abc');
  expect(listener).toHaveBeenCalledTimes(1);
  clearJamLink();
  expect(pendingJamLink()).toBeNull();
  expect(listener).toHaveBeenCalledTimes(2);
  unsubscribe();
});

test("friends' confirmed sets show while they train and expand on demand", async () => {
  renderPanels({ kind: 'detail', id: 7 });
  expect(await screen.findByText('2 sets done')).toBeTruthy();
  expect(screen.queryByText('1. Squat')).toBeNull();
  // Alice has nothing to show yet.
  expect(screen.getByLabelText("See Alice's sets")).toBeDisabled();
  fireEvent.press(screen.getByLabelText("See Bob's sets"));
  expect(await screen.findByText('1. Squat')).toBeTruthy();
  expect(jamsApi.progress).toHaveBeenCalledWith(7, expect.any(AbortSignal));
  fireEvent.press(screen.getByLabelText("See Bob's sets"));
  expect(screen.queryByText('1. Squat')).toBeNull();
});
