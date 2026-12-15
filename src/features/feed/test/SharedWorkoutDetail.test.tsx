import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { trainingApi } from '@/features/training/api';
import { exampleExercise } from '@/features/training/test/fixtures';
import type { CompletedSession } from '@/features/training/schemas';
import { feedApi } from '../api';
import { SharedWorkoutDetail } from '../components/SharedWorkoutDetail';
import { makePost } from './fixtures';

jest.mock('@expo/vector-icons', () => ({ Feather: 'Icon', Ionicons: 'Icon' }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../api', () => ({
  feedApi: {
    workout: jest.fn(),
    collaboratorWorkouts: jest.fn(),
  },
}));
jest.mock('@/features/training/api', () => ({
  trainingApi: {
    session: jest.fn(),
    updateSession: jest.fn(),
    exercises: jest.fn(),
    exercise: jest.fn(),
    bodyParts: jest.fn(),
  },
}));

const ownedSession: CompletedSession = {
  id: 7,
  client_session_id: null,
  routine_id: null,
  title: 'Push day',
  activity_type: 'gym',
  state: 'completed',
  started_at: '2026-10-28T10:00:00Z',
  ended_at: '2026-10-28T10:45:00Z',
  total_reps: 8,
  total_volume_kg: '640.00',
  has_closed_league_round: false,
  exercises: [
    {
      id: 1,
      exercise_order: 1,
      exercise: exampleExercise,
      sets: [
        {
          set_number: 1,
          reps: 8,
          weight_kg: '80.00',
          weight: { value: '80.00', unit: 'kg' },
          duration_seconds: null,
          distance_km: null,
        },
      ],
    },
  ],
};

let activeClient: QueryClient | null = null;

function renderShared(isMine: boolean) {
  const post = makePost({
    is_mine: isMine,
    author: { id: isMine ? 1 : 2, display_name: isMine ? 'Alice' : 'Bob', has_picture: false },
  });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { gcTime: 0 },
    },
  });
  activeClient = client;
  return render(
    <QueryClientProvider client={client}>
      <SharedWorkoutDetail accountId={1} post={post} onBack={jest.fn()} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.resetAllMocks();
});

afterEach(() => {
  cleanup();
  activeClient?.clear();
  activeClient = null;
});

test('a collaborative Jam post pages through each participant’s own workout', async () => {
  const base = makePost().workout!;
  const post = makePost({
    is_mine: true,
    author: { id: 1, display_name: 'Alice', has_picture: false },
    workout: {
      ...base,
      jam: { id: 5, title: 'Legs', partners: [{ id: 2, display_name: 'Bob', has_picture: false }] },
    },
  });
  const done = (name: string, reps: number, kg: string) => ({
    ...base,
    total_volume_kg: kg,
    detailed_exercises: [
      {
        exercise_id: 1,
        name,
        image_url: null,
        sets: [
          { set_number: 1, reps, weight_kg: '40.00', duration_seconds: null, distance_km: null },
        ],
      },
    ],
  });
  jest.mocked(feedApi.collaboratorWorkouts).mockResolvedValue({
    items: [
      { person: post.author, is_author: true, workout: done('Squat', 10, '400.00') },
      {
        person: { id: 2, display_name: 'Bob', has_picture: false },
        is_author: false,
        workout: done('Lunge', 12, '480.00'),
      },
    ],
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  activeClient = client;
  render(
    <QueryClientProvider client={client}>
      <SharedWorkoutDetail accountId={1} post={post} onBack={jest.fn()} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('1. Squat')).toBeTruthy();
  expect(feedApi.workout).not.toHaveBeenCalled();
  expect(screen.getByLabelText("1 of 2: Alice's workout")).toBeTruthy();
  // The author can edit their own workout from their post.
  expect(screen.getByRole('button', { name: 'Edit workout' })).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: "Next person's workout" }));
  expect(await screen.findByText('1. Lunge')).toBeTruthy();
  expect(screen.getByLabelText("2 of 2: Bob's workout")).toBeTruthy();
  expect(screen.queryByText('1. Squat')).toBeNull();
  // But never someone else's.
  expect(screen.queryByRole('button', { name: 'Edit workout' })).toBeNull();

  fireEvent.press(screen.getByRole('button', { name: "Previous person's workout" }));
  expect(await screen.findByText('1. Squat')).toBeTruthy();

  // Swiping the pages switches the workout too, as on the web where no momentum event fires.
  fireEvent(screen.getByTestId('collaborator-pages-frame'), 'layout', {
    nativeEvent: { layout: { width: 300, height: 80, x: 0, y: 0 } },
  });
  fireEvent.scroll(screen.getByTestId('collaborator-pages'), {
    nativeEvent: { contentOffset: { x: 300, y: 0 } },
  });
  expect(await screen.findByText('1. Lunge')).toBeTruthy();
  expect(screen.getByLabelText("2 of 2: Bob's workout")).toBeTruthy();
});

test('does not offer editing on another user’s shared workout post', async () => {
  const post = makePost();
  jest.mocked(feedApi.workout).mockResolvedValue({
    ...post.workout!,
    detailed_exercises: [
      {
        exercise_id: 1,
        name: 'Bench press',
        image_url: null,
        sets: [
          {
            set_number: 1,
            reps: 8,
            weight_kg: '80.00',
            duration_seconds: null,
            distance_km: null,
          },
        ],
      },
    ],
  });

  renderShared(false);
  expect(await screen.findByText('1. Bench press')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Edit workout' })).toBeNull();
  expect(trainingApi.session).not.toHaveBeenCalled();
});

test('allows the owner to edit their workout directly from a shared post and refreshes detail', async () => {
  const post = makePost({ is_mine: true });
  jest
    .mocked(feedApi.workout)
    .mockResolvedValueOnce({
      ...post.workout!,
      title: 'Push day',
      detailed_exercises: [
        {
          exercise_id: 1,
          name: 'Bench press',
          image_url: null,
          sets: [
            {
              set_number: 1,
              reps: 8,
              weight_kg: '80.00',
              duration_seconds: null,
              distance_km: null,
            },
          ],
        },
      ],
    })
    .mockResolvedValueOnce({
      ...post.workout!,
      title: 'Push day edited',
      total_volume_kg: '800.00',
      detailed_exercises: [
        {
          exercise_id: 1,
          name: 'Bench press',
          image_url: null,
          sets: [
            {
              set_number: 1,
              reps: 10,
              weight_kg: '80.00',
              duration_seconds: null,
              distance_km: null,
            },
          ],
        },
      ],
    });
  jest
    .mocked(trainingApi.session)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(ownedSession);
  jest
    .mocked(trainingApi.updateSession)
    .mockResolvedValue({ ...ownedSession, title: 'Push day edited' });

  renderShared(true);

  fireEvent.press(await screen.findByRole('button', { name: 'Edit workout' }));
  // Retry loading the owner's session on transient error
  fireEvent.press(await screen.findByText('Retry'));

  const titleField = await screen.findByLabelText('Workout title');
  fireEvent.changeText(titleField, 'Push day edited');
  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));

  await waitFor(() =>
    expect(trainingApi.updateSession).toHaveBeenCalledWith(
      7,
      {
        title: 'Push day edited',
        exercises: [{ exercise_id: 1, sets: [{ reps: 8, weight_kg: '80.00' }] }],
      },
      'kg',
    ),
  );
  expect(await screen.findByRole('header', { name: 'Push day edited' })).toBeTruthy();
});

test('tapping an exercise on workout detail opens exercise details', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
  const basePost = makePost({ is_mine: false });
  jest.mocked(feedApi.workout).mockResolvedValue({
    ...basePost.workout!,
    detailed_exercises: [
      {
        exercise_id: 1,
        name: 'Bench press',
        image_url: null,
        sets: [
          {
            set_number: 1,
            reps: 8,
            weight_kg: '80.00',
            duration_seconds: null,
            distance_km: null,
          },
        ],
      },
    ],
  });
  jest
    .mocked(trainingApi.exercise)
    .mockResolvedValue({ ...exampleExercise, id: 1, name: 'Bench press' });

  renderShared(false);

  fireEvent.press(await screen.findByRole('button', { name: 'Bench press' }));
  await waitFor(() => expect(trainingApi.exercise).toHaveBeenCalledWith(1, expect.anything()));
  expect(await screen.findByRole('header', { name: 'Bench press' })).toBeTruthy();
});
