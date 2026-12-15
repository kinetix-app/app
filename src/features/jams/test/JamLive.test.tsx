import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { LanguageProvider } from '@/i18n/Language';
import { jamsApi } from '../api';
import { JamPanels } from '../components/JamPanels';
import { JamSessionBar } from '../components/JamSessionBar';
import { jamLiveUrl, withParticipant } from '../live';
import type { JamDetail, JamProgress } from '../schemas';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/features/friends/api', () => ({
  ...jest.requireActual('@/features/friends/api'),
  friendsApi: { picture: jest.fn() },
}));
jest.mock('@/config/environment', () => ({
  ...jest.requireActual('@/config/environment'),
  getApiBaseUrl: () => 'https://api.test',
}));
jest.mock('@/services/authService', () => ({
  authService: { getAuthorizationHeader: jest.fn(async () => 'Basic c2VjcmV0') },
}));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  jamsApi: { detail: jest.fn(), progress: jest.fn(), list: jest.fn() },
}));

/** A WebSocket the test drives by hand. */
class FakeSocket {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

const alice = { id: 1, display_name: 'Alice', has_picture: false };
const bob = { id: 2, display_name: 'Bob', has_picture: false };
const jam: JamDetail = {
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
    { person: bob, joined_at: '2026-12-03T10:05:00Z', finished: false },
  ],
  my_session_id: null,
};
const joined: JamProgress = {
  participants: [
    { person: alice, status: 'joined', exercises: [] },
    { person: bob, status: 'joined', exercises: [] },
  ],
};
const set = (number: number, reps: number, kg: string) => ({
  set_number: number,
  reps,
  weight_kg: kg,
  duration_seconds: null,
  distance_km: null,
});

const originalWebSocket = global.WebSocket;
const clients: QueryClient[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  FakeSocket.instances = [];
  global.WebSocket = FakeSocket as unknown as typeof WebSocket;
  jest.mocked(jamsApi.detail).mockResolvedValue(jam);
  jest.mocked(jamsApi.progress).mockResolvedValue(joined);
});

afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  jest.useRealTimers();
  global.WebSocket = originalWebSocket;
});

function renderJam() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <LanguageProvider language="en">
      <QueryClientProvider client={client}>
        <JamPanels
          accountId={1}
          view={{ kind: 'detail', id: 7 }}
          active
          workoutActions={{
            activeDraft: false,
            available: true,
            start: jest.fn(),
            resume: jest.fn(),
          }}
          onChange={jest.fn()}
        />
      </QueryClientProvider>
    </LanguageProvider>,
  );
}

async function connect() {
  const socket = FakeSocket.instances.at(-1)!;
  await act(async () => socket.open());
  await act(async () => socket.receive({ type: 'snapshot', jam, progress: joined }));
  return socket;
}

test('the live URL uses the API origin with ws or wss', () => {
  expect(jamLiveUrl('https://api.test', 7)).toBe('wss://api.test/api/v1/jams/7/live');
  expect(jamLiveUrl('http://127.0.0.1:8000', 7)).toBe('ws://127.0.0.1:8000/api/v1/jams/7/live');
});

test('a participant update replaces only that participant', () => {
  const training = { person: bob, status: 'training' as const, exercises: [] };
  expect(withParticipant(joined, training)?.participants).toEqual([
    joined.participants[0],
    training,
  ]);
  const carol = { person: { id: 3, display_name: 'Carol', has_picture: false } };
  expect(
    withParticipant(joined, { ...carol, status: 'joined', exercises: [] })?.participants,
  ).toHaveLength(3);
  expect(withParticipant(undefined, training)).toBeUndefined();
});

test("a friend's saved sets appear with their values without a refresh", async () => {
  renderJam();
  expect(await screen.findByText('Bob')).toBeTruthy();
  const socket = FakeSocket.instances[0];
  expect(socket.url).toBe('wss://api.test/api/v1/jams/7/live');
  const socketPushes = await connect();
  // Credentials go in the first message, not in the URL.
  expect(socketPushes.sent[0]).toEqual({ type: 'auth', authorization: 'Basic c2VjcmV0' });
  const polled = jest.mocked(jamsApi.progress).mock.calls.length;

  await act(async () =>
    socket.receive({
      type: 'participant',
      jam_id: 7,
      participant_id: 2,
      client_session_id: 'draft-1',
      session_id: null,
      participant: {
        person: bob,
        status: 'training',
        exercises: [
          { exercise_id: 3, name: 'Squat', image_url: null, sets: [set(1, 10, '40.00')] },
        ],
      },
    }),
  );
  expect(await screen.findByText('Training now')).toBeTruthy();
  expect(screen.getByText('1 set done')).toBeTruthy();
  fireEvent.press(screen.getByLabelText("See Bob's sets"));
  expect(screen.getByText(/40/)).toBeTruthy();

  await act(async () =>
    socket.receive({
      type: 'participant',
      jam_id: 7,
      participant_id: 2,
      client_session_id: 'draft-1',
      session_id: null,
      participant: {
        person: bob,
        status: 'training',
        exercises: [
          {
            exercise_id: 3,
            name: 'Squat',
            image_url: null,
            sets: [set(1, 10, '40.00'), set(2, 9, '42.50')],
          },
        ],
      },
    }),
  );
  expect(await screen.findByText('2 sets done')).toBeTruthy();
  expect(screen.getByText(/42\.5/)).toBeTruthy();
  // Pushed, not polled.
  expect(jest.mocked(jamsApi.progress).mock.calls.length).toBe(polled);
});

test('the end of the Jam is pushed to the screen', async () => {
  renderJam();
  await screen.findByText('Bob');
  const socket = await connect();
  await act(async () =>
    socket.receive({
      type: 'jam',
      jam: { ...jam, is_open: false, ended_at: '2026-12-03T11:00:00Z' },
      progress: joined,
    }),
  );
  expect(await screen.findByText(/This Jam has ended/)).toBeTruthy();
});

test('a Jam that closed because everyone finished says so', async () => {
  renderJam();
  await screen.findByText('Bob');
  const socket = await connect();
  await act(async () =>
    socket.receive({
      type: 'jam',
      jam: {
        ...jam,
        is_open: false,
        ended_at: '2026-12-03T11:00:00Z',
        ended_by: null,
        end_reason: 'everyone_finished',
      },
      progress: joined,
    }),
  );
  expect(await screen.findByText(/Everyone finished, so the Jam closed/)).toBeTruthy();
});

function renderBar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <LanguageProvider language="en">
      <QueryClientProvider client={client}>
        <JamSessionBar accountId={1} jamId={7} />
      </QueryClientProvider>
    </LanguageProvider>,
  );
}

test('the ongoing workout shows who is in the Jam and what each one is doing', async () => {
  renderBar();
  expect(await screen.findByText('Jam · Leg day')).toBeTruthy();
  expect(screen.getByText('You')).toBeTruthy();
  const socket = await connect();
  await act(async () =>
    socket.receive({
      type: 'participant',
      jam_id: 7,
      participant_id: 2,
      client_session_id: 'draft-1',
      session_id: null,
      participant: {
        person: bob,
        status: 'training',
        exercises: [
          { exercise_id: 3, name: 'Squat', image_url: null, sets: [set(1, 12, '30.00')] },
        ],
      },
    }),
  );
  fireEvent.press(await screen.findByLabelText('See what Bob is doing, Training now'));
  expect(screen.getByTestId('jam-person-sheet')).toBeTruthy();
  expect(screen.getByText('Training now · 1 set done')).toBeTruthy();
  expect(screen.getByText(/Squat/)).toBeTruthy();
  expect(screen.getByText(/30/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Close Bob's training"));
  expect(screen.queryByTestId('jam-person-sheet')).toBeNull();

  fireEvent.press(screen.getByLabelText('See what You is doing, Joined'));
  expect(screen.getByText('No sets saved yet.')).toBeTruthy();
});

test('a dropped socket reconnects and reloads, but not after being refused', async () => {
  jest.useFakeTimers();
  renderJam();
  await act(async () => {
    await jest.runOnlyPendingTimersAsync();
  });
  const first = await connect();
  await act(async () => first.drop(1006));
  expect(FakeSocket.instances).toHaveLength(1);
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(FakeSocket.instances).toHaveLength(2);
  // The new connection authenticates again and starts from a fresh snapshot.
  const second = await connect();
  expect(second.sent[0]).toMatchObject({ type: 'auth' });

  await act(async () => second.drop(4404));
  await act(async () => {
    jest.advanceTimersByTime(60_000);
  });
  expect(FakeSocket.instances).toHaveLength(2);
});
