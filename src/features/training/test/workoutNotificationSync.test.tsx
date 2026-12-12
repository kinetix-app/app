import React from 'react';
import { Text, View } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider, useSession } from '../components/SessionProvider';
import { Button } from '../components/ui';
import { sessionStorage } from '../sessionStorage';
import { trainingApi } from '../api';
import { exampleExercise, exampleRoutine } from './fixtures';
import type { Routine } from '../schemas';
import {
  completeWorkoutNotificationAction,
  dismissWorkoutNotification,
  ensureWorkoutNotificationPermission,
  isWorkoutNotificationSupported,
  subscribeWorkoutNotificationSaveSet,
  syncWorkoutNotification,
  type WorkoutNotificationPayload,
  type WorkoutNotificationSaveSetEvent,
} from '@/services/notifications/workoutNotification';

jest.mock(
  '@react-native-async-storage/async-storage',
  () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }),
  { virtual: true },
);
jest.mock('expo-crypto', () => {
  let i = 0;
  return { randomUUID: () => `3e17c183-38a9-4b5c-b953-${String(++i).padStart(12, '0')}` };
});
jest.mock('../api', () => ({
  trainingApi: {
    draft: jest.fn(),
    saveDraft: jest.fn(),
    finishDraft: jest.fn(),
    discardDraft: jest.fn(),
    exercise: jest.fn(),
    lastConfiguration: jest.fn(),
  },
}));
jest.mock('../sessionStorage', () => ({
  sessionStorage: { load: jest.fn(), save: jest.fn(), clear: jest.fn() },
}));
jest.mock('@/services/notifications/workoutNotification', () => ({
  isWorkoutNotificationSupported: jest.fn(),
  ensureWorkoutNotificationPermission: jest.fn(),
  syncWorkoutNotification: jest.fn(),
  dismissWorkoutNotification: jest.fn(),
  completeWorkoutNotificationAction: jest.fn(),
  subscribeWorkoutNotificationSaveSet: jest.fn(),
}));

const twoExerciseRoutine: Routine = {
  ...exampleRoutine,
  exercises: [
    {
      ...exampleRoutine.exercises[0],
      id: 101,
      exercise_order: 1,
      exercise: {
        ...exampleExercise,
        id: 1,
        name: 'Bench Press',
        image_url: 'https://cdn.kinetix.test/bench.png',
      },
      default_sets: [
        { set_number: 1, reps: 10, weight_kg: '60.00', duration_seconds: null, distance_km: null },
        { set_number: 2, reps: 8, weight_kg: '65.00', duration_seconds: null, distance_km: null },
      ],
      sets: [
        { set_number: 1, reps: 10, weight_kg: '60.00', duration_seconds: null, distance_km: null },
        { set_number: 2, reps: 8, weight_kg: '65.00', duration_seconds: null, distance_km: null },
      ],
    },
    {
      ...exampleRoutine.exercises[0],
      id: 102,
      exercise_order: 2,
      exercise: {
        ...exampleExercise,
        id: 2,
        name: 'Barbell Squat',
        image_url: 'https://cdn.kinetix.test/squat.png',
      },
      default_sets: [
        { set_number: 1, reps: 5, weight_kg: '100.00', duration_seconds: null, distance_km: null },
      ],
      sets: [
        { set_number: 1, reps: 5, weight_kg: '100.00', duration_seconds: null, distance_km: null },
      ],
    },
  ],
};

function Harness() {
  const session = useSession();
  return (
    <View>
      <Text>{session.ready ? 'ready' : 'loading'}</Text>
      <Text testID="selected">{session.selected ?? 'none'}</Text>
      <Text testID="draft">{JSON.stringify(session.draft)}</Text>
      <Button title="Start Empty" onPress={() => session.start()} />
      <Button title="Start Routine" onPress={() => session.start(twoExerciseRoutine)} />
      <Button
        title="Expand Second"
        onPress={() => {
          const second = session.draft?.exercises[1];
          if (second) session.setSelected(second.id);
        }}
      />
      <Button title="Finish" onPress={() => void session.finish()} />
      <Button title="Discard" onPress={() => void session.discard()} />
    </View>
  );
}

let actionListener: ((event: WorkoutNotificationSaveSetEvent) => void) | null = null;

function latestNotificationPayload(): WorkoutNotificationPayload | undefined {
  const calls = jest.mocked(syncWorkoutNotification).mock.calls;
  return calls.length ? calls[calls.length - 1][0] : undefined;
}

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider accountId={1} onSignOut={jest.fn()}>
        <Harness />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  actionListener = null;
  jest.mocked(isWorkoutNotificationSupported).mockReturnValue(true);
  jest.mocked(ensureWorkoutNotificationPermission).mockResolvedValue(true);
  jest.mocked(syncWorkoutNotification).mockResolvedValue();
  jest.mocked(dismissWorkoutNotification).mockResolvedValue();
  jest.mocked(completeWorkoutNotificationAction).mockResolvedValue();
  jest.mocked(subscribeWorkoutNotificationSaveSet).mockImplementation((listener) => {
    actionListener = listener;
    return () => {
      actionListener = null;
    };
  });
  jest.mocked(sessionStorage.load).mockResolvedValue(null);
  jest.mocked(sessionStorage.save).mockResolvedValue();
  jest.mocked(sessionStorage.clear).mockResolvedValue();
  jest.mocked(trainingApi.draft).mockResolvedValue(null);
  jest
    .mocked(trainingApi.saveDraft)
    .mockImplementation(async (id, value) => ({ ...value, client_session_id: id, state: 'draft' }));
  jest.mocked(trainingApi.discardDraft).mockResolvedValue();
  jest.mocked(trainingApi.finishDraft).mockResolvedValue({
    id: 99,
    client_session_id: '3e17c183-38a9-4b5c-b953-000000000001',
    routine_id: 1,
    started_at: '2026-12-02T10:00:00Z',
    ended_at: '2026-12-02T10:30:00Z',
    exercises: [],
  } as never);
});

test('syncs empty session notification and dismisses on discard', async () => {
  mount();
  await screen.findByText('ready');

  fireEvent.press(screen.getByText('Start Empty'));
  await waitFor(() =>
    expect(latestNotificationPayload()).toMatchObject({
      mode: 'empty',
      statusText: 'Add an exercise to get started',
      canSaveSet: false,
    }),
  );

  jest.mocked(dismissWorkoutNotification).mockClear();
  fireEvent.press(screen.getByText('Discard'));
  await waitFor(() => expect(dismissWorkoutNotification).toHaveBeenCalled());
});

test('saves sets from notification, advances exercises, shows completed state, and dismisses on finish', async () => {
  mount();
  await screen.findByText('ready');

  fireEvent.press(screen.getByText('Start Routine'));
  await waitFor(() =>
    expect(latestNotificationPayload()).toMatchObject({
      mode: 'exercise_pending',
      exerciseName: 'Bench Press',
      setProgressText: 'Set 1 of 2',
      previousValuesText: '60.00 kg · 10 reps',
      canSaveSet: true,
    }),
  );

  // Expanding the second exercise updates the notification immediately.
  fireEvent.press(screen.getByText('Expand Second'));
  await waitFor(() =>
    expect(latestNotificationPayload()).toMatchObject({
      mode: 'exercise_pending',
      exerciseName: 'Barbell Squat',
      setProgressText: 'Set 1 of 1',
      previousValuesText: '100.00 kg · 5 reps',
      canSaveSet: true,
    }),
  );

  // Saving the expanded exercise's only set from the notification advances circularly back to Bench Press.
  const squatPayload = latestNotificationPayload()!;
  await act(async () => {
    actionListener?.({
      slotId: squatPayload.slotId!,
      setId: squatPayload.setId!,
      actionId: 'action-1',
    });
  });

  await waitFor(() => expect(completeWorkoutNotificationAction).toHaveBeenCalledWith('action-1'));
  await waitFor(() =>
    expect(latestNotificationPayload()).toMatchObject({
      mode: 'exercise_pending',
      exerciseName: 'Bench Press',
      setProgressText: 'Set 1 of 2',
      previousValuesText: '60.00 kg · 10 reps',
      canSaveSet: true,
    }),
  );

  // Save Bench Press set 1 from notification -> stays on Bench Press, advances to Set 2 of 2.
  const benchSet1 = latestNotificationPayload()!;
  await act(async () => {
    actionListener?.({
      slotId: benchSet1.slotId!,
      setId: benchSet1.setId!,
      actionId: 'action-2',
    });
  });
  await waitFor(() => expect(completeWorkoutNotificationAction).toHaveBeenCalledWith('action-2'));
  await waitFor(() =>
    expect(latestNotificationPayload()).toMatchObject({
      mode: 'exercise_pending',
      exerciseName: 'Bench Press',
      setProgressText: 'Set 2 of 2',
      previousValuesText: '65.00 kg · 8 reps',
      canSaveSet: true,
    }),
  );

  // Save Bench Press set 2 from notification -> all exercises finished; shows Bench Press (last completed).
  const benchSet2 = latestNotificationPayload()!;
  await act(async () => {
    actionListener?.({
      slotId: benchSet2.slotId!,
      setId: benchSet2.setId!,
      actionId: 'action-3',
    });
  });
  await waitFor(() => expect(completeWorkoutNotificationAction).toHaveBeenCalledWith('action-3'));
  await waitFor(() =>
    expect(latestNotificationPayload()).toMatchObject({
      mode: 'exercise_completed',
      exerciseName: 'Bench Press',
      setProgressText: null,
      previousValuesText: null,
      statusText: 'Exercise finished',
      canSaveSet: false,
      saveButtonLabel: null,
    }),
  );

  // Finishing the session dismisses the notification.
  jest.mocked(dismissWorkoutNotification).mockClear();
  fireEvent.press(screen.getByText('Finish'));
  await waitFor(() => expect(dismissWorkoutNotification).toHaveBeenCalled());
});
