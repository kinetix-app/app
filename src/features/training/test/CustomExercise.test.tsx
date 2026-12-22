import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiError } from '@/services/apiClient';
import { trainingApi } from '../api';
import { ExerciseDetails } from '../components/ExerciseDetails';
import { ExerciseImage } from '../components/ExerciseImage';
import { ExercisePicker } from '../components/ExercisePicker';
import { OngoingSession } from '../components/OngoingSession';
import { useSession } from '../components/SessionProvider';
import { useOptionalFormCheck } from '@/features/formcheck';
import * as exercisePicture from '../components/exercisePicture';
import type { Exercise } from '../schemas';
import { exampleExercise } from './fixtures';

jest.mock('@expo/vector-icons', () => ({ Feather: 'Icon', Ionicons: 'Icon' }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock(
  '@react-native-async-storage/async-storage',
  () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  }),
  { virtual: true },
);
jest.mock('react-native-draggable-flatlist', () => {
  const { FlatList } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      renderItem,
      ...props
    }: import('react-native-draggable-flatlist').DraggableFlatListProps<unknown>) => (
      <FlatList
        {...props}
        renderItem={({ item, index }: { item: unknown; index: number }) =>
          renderItem({
            item,
            getIndex: () => index,
            drag: jest.fn(),
            isActive: false,
          })
        }
      />
    ),
  };
});
jest.mock('../components/SessionProvider', () => ({
  useSession: jest.fn(),
}));
jest.mock('@/features/formcheck', () => ({
  ...jest.requireActual('@/features/formcheck'),
  useOptionalFormCheck: jest.fn(),
}));

jest.mock('../api', () => ({
  trainingApi: {
    exercises: jest.fn(),
    bodyParts: jest.fn(),
    exercise: jest.fn(),
    createExercise: jest.fn(),
    updateExercise: jest.fn(),
    deleteExercise: jest.fn(),
    bookmarkExercise: jest.fn(),
    unbookmarkExercise: jest.fn(),
    picture: jest.fn(),
    exerciseHistory: jest.fn(),
    exerciseEvolution: jest.fn(),
  },
}));

const customExerciseFixture: Exercise = {
  id: 99,
  name: 'Bulgarian Split Squat',
  activity_type: 'gym',
  overview: 'Rear foot elevated squat.',
  target_muscles: null,
  secondary_muscles: null,
  body_parts: ['THIGHS'],
  equipments: null,
  instructions: null,
  image_url: '/api/v1/exercises/99/picture?v=rev1',
  video_url: null,
  bookmarked: false,
  is_custom: true,
  form_check: false,
};

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

let client: QueryClient;
const originalFileReader = globalThis.FileReader;

class MockFileReader {
  static readonly LOADING = 1;
  readyState = 0;
  result: string | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  abort() {}
  readAsDataURL() {
    this.result = 'data:image/webp;base64,AAAA';
    this.onload?.();
  }
}

function wrap(ui: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.FileReader = MockFileReader as unknown as typeof FileReader;
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  jest.mocked(trainingApi.bodyParts).mockResolvedValue({ items: ['CHEST', 'THIGHS'] });
  jest.mocked(trainingApi.exercises).mockResolvedValue({
    items: [exampleExercise],
    limit: 20,
    offset: 0,
  });
  jest.mocked(trainingApi.exercise).mockResolvedValue(customExerciseFixture);
  jest.mocked(trainingApi.picture).mockResolvedValue(new Blob(['webp'], { type: 'image/webp' }));
});

afterEach(() => {
  client.clear();
  globalThis.FileReader = originalFileReader;
  jest.restoreAllMocks();
});

test('creates a custom exercise from ExercisePicker, auto-selects it, and supports origin filtering', async () => {
  const created: Exercise = { ...customExerciseFixture, image_url: null };
  jest.mocked(trainingApi.createExercise).mockResolvedValue(created);
  jest.spyOn(exercisePicture, 'pickExercisePicture').mockResolvedValue({
    asset: {
      uri: 'file:///squat.jpg',
      width: 400,
      height: 400,
      fileName: 'squat.jpg',
      mimeType: 'image/jpeg',
    },
  });
  const onSelect = jest.fn(() => [created.id]);
  const onClose = jest.fn();

  render(wrap(<ExercisePicker accountId={7} onSelect={onSelect} onClose={onClose} />));
  await screen.findByText('Bench press');
  expect(screen.queryByText('Catalogue')).toBeNull();

  // Origin filter via BodyPartFilter queries backend with origin=custom and shows empty state CTA when empty.
  jest.mocked(trainingApi.exercises).mockResolvedValueOnce({ items: [], limit: 20, offset: 0 });
  fireEvent.press(screen.getByLabelText('Filter body parts'));
  fireEvent.press(await screen.findByLabelText('Custom exercises only'));
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      [],
      0,
      expect.anything(),
      '',
      '',
      undefined,
      'custom',
    ),
  );
  await screen.findByText('You have no custom exercises yet.');

  // Open create form.
  fireEvent.press(screen.getAllByLabelText('Create exercise')[0]);
  await screen.findByTestId('custom-exercise-form');

  // Empty name validation.
  fireEvent.press(screen.getByLabelText('Create exercise'));
  expect(await screen.findByText('Enter an exercise name.')).toBeTruthy();
  expect(trainingApi.createExercise).not.toHaveBeenCalled();

  // Fill fields including cardio toggle, gym toggle, body parts, description, and photo.
  fireEvent.changeText(screen.getByLabelText('Exercise name'), 'Bulgarian Split Squat');
  fireEvent.press(screen.getByLabelText('Cardio'));
  expect(screen.getByText('Records distance and duration.')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Gym'));
  expect(screen.getByText('Records weight (kg/lb) and repetitions.')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Thighs'));
  fireEvent.changeText(
    screen.getByLabelText('Description (optional)'),
    'Rear foot elevated squat.',
  );
  fireEvent.press(screen.getByLabelText('Choose exercise photo'));
  await screen.findByLabelText('Remove exercise photo');

  jest.mocked(trainingApi.exercises).mockResolvedValue({
    items: [created],
    limit: 20,
    offset: 0,
  });
  fireEvent.press(screen.getByLabelText('Create exercise'));

  await waitFor(() => expect(trainingApi.createExercise).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByTestId('custom-exercise-form')).toBeNull());
  // Newly created exercise is auto-selected!
  await screen.findByText('Add exercises (1)');
  expect(screen.getAllByText('Custom').length).toBeGreaterThanOrEqual(2);
  fireEvent.press(screen.getByText('Add exercises (1)'));
  await waitFor(() => expect(onSelect).toHaveBeenCalledWith([created]));
  expect(onClose).toHaveBeenCalled();
});

test('retains draft on save error and prefills name from empty search state', async () => {
  jest.mocked(trainingApi.exercises).mockResolvedValueOnce({
    items: [exampleExercise],
    limit: 20,
    offset: 0,
  });
  jest.mocked(trainingApi.exercises).mockResolvedValueOnce({ items: [], limit: 20, offset: 0 });
  jest.mocked(trainingApi.createExercise).mockRejectedValueOnce(new ApiError(500));

  render(wrap(<ExercisePicker accountId={7} onSelect={jest.fn()} onClose={jest.fn()} />));
  await screen.findByText('Bench press');

  const search = screen.getByLabelText('Search exercises');
  fireEvent.changeText(search, 'Sled Push');
  fireEvent(search, 'submitEditing');

  const createMatching = await screen.findByLabelText('Create "Sled Push"');
  fireEvent.press(createMatching);
  await screen.findByTestId('custom-exercise-form');
  expect(screen.getByLabelText('Exercise name').props.value).toBe('Sled Push');

  fireEvent.press(screen.getByLabelText('Create exercise'));
  expect(await screen.findByText('Could not save the exercise. Try again.')).toBeTruthy();
  // Draft is preserved after failed save.
  expect(screen.getByLabelText('Exercise name').props.value).toBe('Sled Push');
});

test('edits and deletes custom exercise via 3-dot menu in ExerciseDetails, while hiding menu for catalogue exercises', async () => {
  const onClose = jest.fn();
  const onUpdated = jest.fn();
  const onDeleted = jest.fn();

  // Catalogue exercise has no 3-dot options button.
  jest.mocked(trainingApi.exercise).mockResolvedValueOnce(exampleExercise);
  const catalogueView = render(
    wrap(<ExerciseDetails accountId={7} exerciseId={1} onClose={onClose} />),
  );
  await screen.findByText('Bench press');
  expect(screen.queryByText('Catalogue')).toBeNull();
  expect(screen.queryByLabelText('Exercise options')).toBeNull();
  catalogueView.unmount();

  // Custom exercise shows 3-dot options menu.
  jest.mocked(trainingApi.exercise).mockResolvedValue(customExerciseFixture);
  const updatedExercise: Exercise = {
    ...customExerciseFixture,
    name: 'Bulgarian Split Squat DB',
    image_url: null,
  };
  jest
    .mocked(trainingApi.updateExercise)
    .mockRejectedValueOnce(new ApiError(409))
    .mockResolvedValueOnce(updatedExercise);
  jest
    .mocked(trainingApi.deleteExercise)
    .mockRejectedValueOnce(new ApiError(409))
    .mockResolvedValueOnce(undefined);

  render(
    wrap(
      <ExerciseDetails
        accountId={7}
        exerciseId={99}
        onClose={onClose}
        onUpdated={onUpdated}
        onDeleted={onDeleted}
      />,
    ),
  );
  await screen.findByText('Bulgarian Split Squat');
  expect(screen.getByText('Custom')).toBeTruthy();

  // Open 3-dot menu -> Edit.
  fireEvent.press(screen.getByLabelText('Exercise options'));
  fireEvent.press(await screen.findByLabelText('Edit exercise'));
  await screen.findByTestId('custom-exercise-form');

  fireEvent.changeText(screen.getByLabelText('Exercise name'), 'Bulgarian Split Squat DB');
  fireEvent.press(screen.getByLabelText('Remove exercise photo'));

  // First attempt fails with 409 activity type in use.
  fireEvent.press(screen.getByLabelText('Save changes'));
  expect(
    await screen.findByText(
      'You cannot change the exercise type once it is used in a routine or workout.',
    ),
  ).toBeTruthy();

  // Retry succeeds and updates detail view.
  fireEvent.press(screen.getByLabelText('Save changes'));
  await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(updatedExercise));
  await screen.findByText('Bulgarian Split Squat DB');

  // Open 3-dot menu -> Delete -> Keep exercise returns to menu -> Delete -> 409 error -> retry succeeds.
  fireEvent.press(screen.getByLabelText('Exercise options'));
  fireEvent.press(await screen.findByLabelText('Delete exercise'));
  await screen.findByText(/Delete "Bulgarian Split Squat DB"\?/);
  fireEvent.press(screen.getByLabelText('Keep exercise'));
  await screen.findByLabelText('Edit exercise');
  fireEvent.press(screen.getByLabelText('Delete exercise'));
  await screen.findByText(/Delete "Bulgarian Split Squat DB"\?/);

  fireEvent.press(screen.getByLabelText('Delete exercise'));
  expect(
    await screen.findByText(
      'Remove this exercise from your routines or active workout before deleting it.',
    ),
  ).toBeTruthy();

  fireEvent.press(screen.getByLabelText('Delete exercise'));
  await waitFor(() => expect(trainingApi.deleteExercise).toHaveBeenCalledTimes(2));
  expect(onDeleted).toHaveBeenCalledWith(99);
  expect(onClose).toHaveBeenCalled();
});

test('loads authenticated private exercise images via blob fetch and supports retry on failure', async () => {
  jest
    .mocked(trainingApi.picture)
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce(new Blob(['webp'], { type: 'image/webp' }));

  render(
    wrap(
      <ExerciseImage
        accountId={7}
        imageUrl="/api/v1/exercises/99/picture?v=rev1"
        accessibilityLabel="Split Squat photo"
        style={{ width: 64, height: 64 }}
      />,
    ),
  );

  const retry = await screen.findByLabelText('Retry loading exercise photo');
  fireEvent.press(retry);

  const image = await screen.findByLabelText('Split Squat photo');
  expect(image.props.source).toEqual({ uri: 'data:image/webp;base64,AAAA' });
});

test('excludes custom exercises from AI Form Check even when named like a supported catalogue exercise', async () => {
  const customSquat: Exercise = {
    ...exampleExercise,
    id: 501,
    name: 'Squat',
    is_custom: true,
  };
  const catalogueSquat: Exercise = {
    ...exampleExercise,
    id: 502,
    name: 'Squat',
    is_custom: false,
  };
  jest.mocked(useOptionalFormCheck).mockReturnValue({
    entryFor: () => undefined,
    record: jest.fn(),
    remove: jest.fn(),
    reset: jest.fn(),
  } as unknown as ReturnType<typeof useOptionalFormCheck>);
  jest.mocked(useSession).mockReturnValue({
    accountId: 7,
    draft: {
      clientSessionId: '00000000-0000-0000-0000-000000000001',
      routineId: null,
      name: 'Leg Day',
      startedAt: '2026-12-05T10:00:00Z',
      minimized: false,
      frozen: false,
      exercises: [
        {
          id: 'slot-custom',
          exercise: customSquat,
          guidance: [],
          sets: [{ id: 'set-1', reps: '5', value: '100', unit: 'kg', saved: false }],
        },
        {
          id: 'slot-catalogue',
          exercise: catalogueSquat,
          guidance: [],
          sets: [{ id: 'set-2', reps: '5', value: '100', unit: 'kg', saved: false }],
        },
      ],
    },
    ready: true,
    pending: false,
    syncState: 'saved',
    storageError: false,
    error: null,
    notice: null,
    start: jest.fn(),
    change: jest.fn(),
    saveSet: jest.fn(),
    finish: jest.fn(),
    discard: jest.fn(),
    clearNotice: jest.fn(),
    retrySync: jest.fn(),
  } as unknown as ReturnType<typeof useSession>);

  render(wrap(<OngoingSession />));

  const squatButtons = screen.getAllByLabelText('Edit sets for Squat');
  // Custom Squat slot: AI Form Check button must NOT appear.
  fireEvent.press(squatButtons[0]);
  expect(screen.queryByText(/Record set 1/)).toBeNull();

  // Catalogue Squat slot: AI Form Check button DOES appear.
  fireEvent.press(squatButtons[1]);
  expect(screen.getByText('Record set 1')).toBeTruthy();
});

test('ExercisePicker flags catalogue exercises that support AI Form Check', async () => {
  jest.mocked(trainingApi.exercises).mockResolvedValue({
    items: [
      { ...exampleExercise, id: 601, name: 'Squat', is_custom: false, form_check: true },
      { ...exampleExercise, id: 602, name: 'Squat', is_custom: true, form_check: false },
      // The badge follows the API flag, not the name: a flagged Bench press would show it.
      { ...exampleExercise, form_check: false },
    ],
    limit: 20,
    offset: 0,
  });

  render(wrap(<ExercisePicker accountId={7} onSelect={jest.fn()} onClose={jest.fn()} />));
  await screen.findByText('Bench press');

  // Only the flagged catalogue Squat gets the badge; a custom namesake and Bench press do not.
  expect(screen.getAllByText('Form check')).toHaveLength(1);
  const [catalogueSquat, customSquat] = screen.getAllByLabelText('Select Squat');
  expect(catalogueSquat.props.accessibilityHint).toBe('Form check available');
  expect(customSquat.props.accessibilityHint).toBeUndefined();
  expect(screen.getByLabelText('Select Bench press').props.accessibilityHint).toBeUndefined();
});

test('ExercisePicker filters to exercises with AI Form Check', async () => {
  render(wrap(<ExercisePicker accountId={7} onSelect={jest.fn()} onClose={jest.fn()} />));
  await screen.findByText('Bench press');

  // Custom and form-check filters exclude each other: custom exercises never have form check.
  fireEvent.press(screen.getByLabelText('Filter body parts'));
  fireEvent.press(await screen.findByLabelText('Custom exercises only'));
  fireEvent.press(screen.getByLabelText('Form check exercises only'));
  expect(screen.getByLabelText('Custom exercises only').props.accessibilityState.checked).toBe(
    false,
  );
  jest.mocked(trainingApi.exercises).mockResolvedValue({ items: [], limit: 20, offset: 0 });
  fireEvent.press(screen.getByLabelText('Save filters'));

  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      [],
      0,
      expect.anything(),
      '',
      '',
      undefined,
      undefined,
      true,
    ),
  );
  expect(await screen.findByText('No exercises with form check match your filters.')).toBeTruthy();
  expect(screen.getByLabelText('Filter body parts (1 active)')).toBeTruthy();

  jest.mocked(trainingApi.exercises).mockResolvedValue({
    items: [exampleExercise],
    limit: 20,
    offset: 0,
  });
  fireEvent.press(screen.getByLabelText('Remove form check filter'));
  await screen.findByText('Bench press');
  expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '');
});

test('ExerciseDetails shows creator info and hides edit actions for another user custom exercise', async () => {
  jest.mocked(trainingApi.exercise).mockResolvedValue({
    ...customExerciseFixture,
    is_custom: true,
    is_creator: false,
    creator: { id: 99, display_name: 'Alex Rivera' },
  });
  jest.mocked(trainingApi.exerciseHistory).mockResolvedValue({
    items: [],
    limit: 20,
    offset: 0,
  });

  render(wrap(<ExerciseDetails accountId={7} exerciseId={99} onClose={jest.fn()} />));

  expect(await screen.findByText('Created by Alex Rivera')).toBeTruthy();
  expect(screen.getByText('Custom')).toBeTruthy();
  expect(screen.queryByLabelText('Exercise options')).toBeNull();
});
