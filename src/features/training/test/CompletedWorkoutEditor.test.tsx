import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@/services/apiClient';
import { trainingApi } from '../api';
import { SessionWorkoutDetail } from '../components/SessionWorkoutDetail';
import type { CompletedSession, Exercise } from '../schemas';
import { exampleExercise } from './fixtures';

jest.mock('@expo/vector-icons', () => ({ Feather: 'Icon', Ionicons: 'Icon' }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-video', () => ({
  useVideoPlayer: jest.fn(),
  VideoView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../api', () => ({
  trainingApi: {
    session: jest.fn(),
    updateSession: jest.fn(),
    exercises: jest.fn(),
    bodyParts: jest.fn(),
    exercise: jest.fn(),
  },
}));

const squatExercise: Exercise = {
  ...exampleExercise,
  id: 2,
  name: 'Back squat',
  body_parts: ['THIGHS'],
  target_muscles: ['QUADRICEPS'],
};

const runExercise: Exercise = {
  ...exampleExercise,
  id: 3,
  name: 'Treadmill run',
  activity_type: 'cardio',
  body_parts: ['CARDIO'],
  target_muscles: ['CARDIOVASCULAR'],
};

function makeSession(overrides: Partial<CompletedSession> = {}): CompletedSession {
  return {
    id: 15,
    client_session_id: null,
    routine_id: 4,
    title: 'Strength A',
    activity_type: 'gym',
    state: 'completed',
    started_at: '2026-10-28T10:00:00Z',
    ended_at: '2026-10-28T11:00:00Z',
    total_reps: 8,
    total_volume_kg: '640.00',
    has_closed_league_round: false,
    exercises: [
      {
        id: 100,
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
    ...overrides,
  };
}

let activeClient: QueryClient | null = null;

function renderDetail(editable = true) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { gcTime: 0 },
    },
  });
  activeClient = client;
  const invalidateSpy = jest.spyOn(client, 'invalidateQueries');
  const onBack = jest.fn();
  const view = render(
    <QueryClientProvider client={client}>
      <SessionWorkoutDetail
        accountId={7}
        sessionId={15}
        backLabel="Back to history"
        onBack={onBack}
        editable={editable}
      />
    </QueryClientProvider>,
  );
  return { ...view, client, invalidateSpy, onBack };
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
  jest.mocked(trainingApi.bodyParts).mockResolvedValue({ items: ['CHEST', 'THIGHS'] });
  jest.mocked(trainingApi.exercises).mockResolvedValue({
    items: [
      {
        id: squatExercise.id,
        name: squatExercise.name,
        activity_type: squatExercise.activity_type,
        body_parts: squatExercise.body_parts,
        target_muscles: squatExercise.target_muscles,
        equipments: squatExercise.equipments,
        image_url: squatExercise.image_url,
        bookmarked: false,
        is_custom: false,
        form_check: false,
      },
    ],
    limit: 20,
    offset: 0,
  });
});

afterEach(() => {
  cleanup();
  activeClient?.clear();
  activeClient = null;
});

test('edits title, modifies sets, adds an exercise, saves and invalidates affected caches', async () => {
  const initial = makeSession();
  const updated = makeSession({
    title: 'Updated Push',
    total_reps: 15,
    total_volume_kg: '1400.00',
    exercises: [
      {
        id: 200,
        exercise_order: 1,
        exercise: exampleExercise,
        sets: [
          {
            set_number: 1,
            reps: 10,
            weight_kg: '90.00',
            weight: { value: '90.00', unit: 'kg' },
            duration_seconds: null,
            distance_km: null,
          },
        ],
      },
      {
        id: 201,
        exercise_order: 2,
        exercise: squatExercise,
        sets: [
          {
            set_number: 1,
            reps: 5,
            weight_kg: '100.00',
            weight: { value: '100.00', unit: 'kg' },
            duration_seconds: null,
            distance_km: null,
          },
        ],
      },
    ],
  });
  jest.mocked(trainingApi.session).mockResolvedValue(initial);
  jest.mocked(trainingApi.updateSession).mockResolvedValue(updated);

  const { invalidateSpy } = renderDetail();

  fireEvent.press(await screen.findByRole('button', { name: 'Edit workout' }));
  expect(screen.getByRole('header', { name: 'Edit workout' })).toBeTruthy();
  expect(within(screen.getByTestId('workout-edit-duration')).getByText('1 h')).toBeTruthy();
  expect(screen.queryByText('Elapsed duration is preserved')).toBeNull();

  // Change title
  fireEvent.changeText(screen.getByLabelText('Workout title'), 'Updated Push');

  // Expand Bench press and change kg/reps
  fireEvent.press(screen.getByRole('button', { name: 'Edit sets for Bench press' }));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '90');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), '10');

  // Add Back squat via ExercisePicker
  fireEvent.press(screen.getByRole('button', { name: 'Add exercise' }));
  fireEvent.press(await screen.findByRole('button', { name: 'Select Back squat' }));
  fireEvent.press(screen.getByRole('button', { name: 'Add exercises (1)' }));

  // Expand Back squat (pre-populated with 1 empty set) and fill kg/reps
  fireEvent.press(await screen.findByRole('button', { name: 'Edit sets for Back squat' }));
  fireEvent.changeText(screen.getByLabelText('Exercise 2 set 1 kg'), '100');
  fireEvent.changeText(screen.getByLabelText('Exercise 2 set 1 reps'), '5');

  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));

  await waitFor(() =>
    expect(trainingApi.updateSession).toHaveBeenCalledWith(
      15,
      {
        title: 'Updated Push',
        exercises: [
          { exercise_id: 1, sets: [{ reps: 10, weight_kg: '90' }] },
          { exercise_id: 2, sets: [{ reps: 5, weight_kg: '100' }] },
        ],
      },
      'kg',
    ),
  );

  // Returns to detail view showing updated title and exercises
  expect(await screen.findByRole('header', { name: 'Updated Push' })).toBeTruthy();
  expect(screen.getByText('2. Back squat')).toBeTruthy();
  expect(invalidateSpy).toHaveBeenCalledWith(
    expect.objectContaining({ queryKey: ['training', 7] }),
  );
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['leagues', 7] });
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['feed', 7] });
});

test('cancels cleanly when unchanged and confirms discarding unsaved edits', async () => {
  jest.mocked(trainingApi.session).mockResolvedValue(makeSession());
  renderDetail();

  // Unchanged cancel closes immediately without modal
  fireEvent.press(await screen.findByRole('button', { name: 'Edit workout' }));
  fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(await screen.findByRole('header', { name: 'Strength A' })).toBeTruthy();

  // Dirty cancel prompts confirmation
  fireEvent.press(screen.getByRole('button', { name: 'Edit workout' }));
  fireEvent.changeText(screen.getByLabelText('Workout title'), 'Draft title');
  fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByText('Discard your unsaved changes?')).toBeTruthy();

  // Keep editing preserves the draft
  fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
  expect(screen.getByLabelText('Workout title').props.value).toBe('Draft title');

  // Discard exits and keeps original unchanged
  fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
  expect(await screen.findByRole('header', { name: 'Strength A' })).toBeTruthy();
  expect(trainingApi.updateSession).not.toHaveBeenCalled();
});

test('preserves draft on save failure and rejects empty or invalid workout edits', async () => {
  const initial = makeSession();
  jest.mocked(trainingApi.session).mockResolvedValue(initial);
  jest
    .mocked(trainingApi.updateSession)
    .mockRejectedValueOnce(new ApiError(500, 'Server error'))
    .mockResolvedValueOnce(makeSession({ title: 'Recovered Title' }));

  renderDetail();

  fireEvent.press(await screen.findByRole('button', { name: 'Edit workout' }));

  // Remove the only exercise -> saving must be rejected
  fireEvent.press(screen.getByRole('button', { name: 'Actions for Bench press' }));
  fireEvent.press(screen.getByRole('button', { name: 'Remove exercise' }));
  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
  expect(await screen.findByText('Add at least one exercise with at least one set.')).toBeTruthy();
  expect(trainingApi.updateSession).not.toHaveBeenCalled();

  // Add an exercise back, fill valid set, and test failed save preserving draft
  fireEvent.press(screen.getByRole('button', { name: 'Add exercise' }));
  fireEvent.press(await screen.findByRole('button', { name: 'Select Back squat' }));
  fireEvent.press(screen.getByRole('button', { name: 'Add exercises (1)' }));
  fireEvent.press(await screen.findByRole('button', { name: 'Edit sets for Back squat' }));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '100');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), '5');
  fireEvent.changeText(screen.getByLabelText('Workout title'), 'Recovered Title');

  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
  await waitFor(() => expect(trainingApi.updateSession).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText('Workout title').props.value).toBe('Recovered Title');

  // Retry succeeds
  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
  expect(await screen.findByRole('header', { name: 'Recovered Title' })).toBeTruthy();
});

test('hides closed league round tooltip on read-only detail, shows it in editor, and supports cardio editing', async () => {
  const cardioSession = makeSession({
    has_closed_league_round: true,
    exercises: [
      {
        id: 300,
        exercise_order: 1,
        exercise: runExercise,
        sets: [
          {
            set_number: 1,
            reps: null,
            weight_kg: null,
            weight: null,
            duration_seconds: 600,
            distance_km: '2.00',
          },
        ],
      },
    ],
  });
  jest.mocked(trainingApi.session).mockResolvedValue(cardioSession);
  jest.mocked(trainingApi.updateSession).mockResolvedValue(cardioSession);

  renderDetail();

  // Closed round banner must NOT appear on read-only WorkoutDetail
  expect(await screen.findByRole('header', { name: 'Strength A' })).toBeTruthy();
  expect(screen.queryByTestId('closed-league-round-notice')).toBeNull();

  // Shown only during workout edition inside CompletedWorkoutEditor
  fireEvent.press(screen.getByRole('button', { name: 'Edit workout' }));
  expect(screen.getByTestId('closed-league-round-notice')).toBeTruthy();
  expect(screen.queryByTestId('closed-league-round-tooltip')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Closed league round info' }));
  expect(screen.getByTestId('closed-league-round-tooltip')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'Edit sets for Treadmill run' }));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 distance'), '3.50');
  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));

  await waitFor(() =>
    expect(trainingApi.updateSession).toHaveBeenCalledWith(
      15,
      {
        title: 'Strength A',
        exercises: [{ exercise_id: 3, sets: [{ duration_seconds: 600, distance_km: '3.50' }] }],
      },
      'kg',
    ),
  );
});

test('hides edit action when editable is false', async () => {
  jest.mocked(trainingApi.session).mockResolvedValue(makeSession());
  renderDetail(false);
  expect(await screen.findByRole('header', { name: 'Strength A' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Edit workout' })).toBeNull();
});

test('supports adding/removing sets, reordering exercises, invalid set validation and exercise details', async () => {
  const twoExercises = makeSession({
    exercises: [
      {
        id: 100,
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
      {
        id: 101,
        exercise_order: 2,
        exercise: squatExercise,
        sets: [
          {
            set_number: 1,
            reps: 5,
            weight_kg: '100.00',
            weight: { value: '100.00', unit: 'kg' },
            duration_seconds: null,
            distance_km: null,
          },
        ],
      },
    ],
  });
  jest.mocked(trainingApi.session).mockResolvedValue(twoExercises);
  jest.mocked(trainingApi.exercise).mockResolvedValue(exampleExercise);
  jest.mocked(trainingApi.updateSession).mockResolvedValue(twoExercises);

  renderDetail();

  fireEvent.press(await screen.findByRole('button', { name: 'Edit workout' }));

  // Reorder: move Bench press down (index 0 -> 1) via accessibility action
  fireEvent(
    screen.getByRole('button', { name: 'Edit sets for Bench press' }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'increment' } },
  );

  // Open exercise details and close it
  fireEvent.press(screen.getByRole('button', { name: 'Details for Bench press' }));
  expect(await screen.findByText('Press with control.')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Back' }));

  // Expand Back squat (now exercise 1), add a set, test invalid validation, then remove the added set
  fireEvent.press(screen.getByRole('button', { name: 'Edit sets for Back squat' }));
  fireEvent.press(screen.getByRole('button', { name: 'Add set to exercise 1' }));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 2 kg'), '0');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 2 reps'), '0');
  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
  expect(await screen.findByText('Enter valid set values.')).toBeTruthy();
  expect(trainingApi.updateSession).not.toHaveBeenCalled();

  // Remove the invalid set 2 via its neutral set actions button
  fireEvent.press(screen.getByRole('button', { name: 'Actions for exercise 1 set 2' }));
  fireEvent.press(screen.getByRole('button', { name: 'Remove set' }));

  // Save with the reordered exercises: Back squat first, Bench press second
  fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
  await waitFor(() =>
    expect(trainingApi.updateSession).toHaveBeenCalledWith(
      15,
      {
        title: 'Strength A',
        exercises: [
          { exercise_id: 2, sets: [{ reps: 5, weight_kg: '100.00' }] },
          { exercise_id: 1, sets: [{ reps: 8, weight_kg: '80.00' }] },
        ],
      },
      'kg',
    ),
  );
});
