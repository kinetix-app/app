import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExerciseDetails } from '../components/ExerciseDetails';
import { ExerciseEvolution, rangeStart, duration } from '../components/ExerciseEvolution';
import { trainingApi } from '../api';
import { getAccount } from '@/features/accounts/api';
import { exampleExercise } from './fixtures';
import { LanguageProvider } from '@/i18n/Language';

jest.mock('@expo/vector-icons', () => ({ Feather: 'Icon' }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('../components/ExerciseMedia', () => ({ ExerciseMedia: () => null }));
jest.mock('../api', () => ({
  trainingApi: { exercise: jest.fn(), exerciseHistory: jest.fn(), exerciseEvolution: jest.fn() },
}));
jest.mock('@/features/accounts/api', () => ({ getAccount: jest.fn() }));

function open() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
    >
      <ExerciseDetails accountId={7} exerciseId={1} onClose={jest.fn()} />
    </QueryClientProvider>,
  );
}

function openEvolutionInSpanish() {
  return render(
    <LanguageProvider language="es">
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
      >
        <ExerciseEvolution accountId={7} exerciseId={1} activityType="gym" />
      </QueryClientProvider>
    </LanguageProvider>,
  );
}
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockReturnValue({ remove: jest.fn() } as unknown as ReturnType<
      typeof AccessibilityInfo.addEventListener
    >);
  jest.mocked(trainingApi.exercise).mockResolvedValue(exampleExercise);
  jest
    .mocked(getAccount)
    .mockResolvedValue({ profile: { measurement_system: 'metric' } } as Awaited<
      ReturnType<typeof getAccount>
    >);
  jest.mocked(trainingApi.exerciseEvolution).mockResolvedValue({
    exercise_id: 1,
    activity_type: 'gym',
    weight_unit: 'kg',
    distance_unit: 'km',
    days: [],
  });
});

test('keeps instructions with numbered badges and metadata chips, supports header Add action, and provides accessible history and evolution tabs', async () => {
  jest.mocked(trainingApi.exerciseHistory).mockResolvedValue({ items: [], limit: 20, offset: 0 });
  const onAdd = jest.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
    >
      <ExerciseDetails accountId={7} exerciseId={1} onClose={jest.fn()} onAdd={onAdd} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText('01')).toBeTruthy();
  expect(screen.getByText('Lower, then press.')).toBeTruthy();
  expect(screen.getByText('CHEST')).toBeTruthy();
  expect(screen.getByText('BARBELL')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Add Bench press' }));
  expect(onAdd).toHaveBeenCalledWith(exampleExercise);
  fireEvent.press(screen.getByRole('tab', { name: 'History' }));
  expect(await screen.findByText('No previous sessions for this exercise.')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'History' }).props.accessibilityState.selected).toBe(true);
  fireEvent.press(screen.getByRole('tab', { name: 'Evolution' }));
  expect(
    await screen.findByText('No data in this period. No observations are available yet.'),
  ).toBeTruthy();
  expect(screen.getByTestId('exercise-evolution-chart')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^\d{4}-\d{2}-\d{2},/ })).toBeNull();
  fireEvent.press(screen.getByRole('tab', { name: 'Instructions' }));
  expect(screen.getByText('Lower, then press.')).toBeTruthy();
});

test('trims long exercise overviews to 100 chars with View more and View less toggle', async () => {
  const longOverview =
    'A foundational compound pushing exercise that targets the pectoralis major, anterior deltoids, and triceps across a controlled full range of motion.';
  jest.mocked(trainingApi.exercise).mockResolvedValue({
    ...exampleExercise,
    overview: longOverview,
  });
  open();
  const viewMore = await screen.findByRole('button', { name: 'View more' });
  expect(viewMore).toBeTruthy();
  expect(screen.queryByText(/full range of motion/)).toBeNull();
  fireEvent.press(viewMore);
  expect(screen.getByRole('button', { name: 'View less' })).toBeTruthy();
  expect(screen.getByText(/full range of motion/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'View less' }));
  expect(screen.getByRole('button', { name: 'View more' })).toBeTruthy();
});

test('retries history and loads the next page with tabular sets, inline top set marker and view link', async () => {
  const set = {
    set_number: 1,
    reps: 12,
    weight_kg: '40',
    weight: { value: '40', unit: 'kg' as const },
    duration_seconds: null,
    distance_km: null,
  };
  const item = {
    session_id: 1,
    started_at: '2026-10-24T16:00:00Z',
    ended_at: '2026-10-24T16:45:00Z',
    name: 'Workout',
    activity_type: 'gym',
    sets: [
      set,
      { ...set },
      {
        ...set,
        reps: null,
        weight: null,
        weight_kg: null,
        distance_km: '1.25',
        duration_seconds: 750,
      },
    ],
  };
  jest
    .mocked(trainingApi.exerciseHistory)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [item], limit: 1, offset: 0 })
    .mockResolvedValueOnce({ items: [], limit: 1, offset: 1 });
  open();
  fireEvent.press(await screen.findByRole('tab', { name: 'History' }));
  fireEvent.press(await screen.findByText('Retry'));
  expect(await screen.findByText('TOP')).toBeTruthy();
  expect(screen.getAllByText('12 reps')).toHaveLength(2);
  expect(screen.getAllByText('40 kg')).toHaveLength(2);
  expect(screen.getByText('00:12:30')).toBeTruthy();
  expect(screen.getByText('1.25 km')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'View workout 1' })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Load more history' }));
  await waitFor(() =>
    expect(trainingApi.exerciseHistory).toHaveBeenLastCalledWith(1, 1, expect.anything()),
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(screen.queryByText('Load more history')).toBeNull();
  expect(screen.getByText('Workout')).toBeTruthy();
  expect(trainingApi.exerciseHistory).toHaveBeenLastCalledWith(1, 1, expect.anything());
});

test('selects observations, resets on metric change and explains estimates', async () => {
  const date = new Date().toISOString().slice(0, 10);
  jest.mocked(trainingApi.exerciseEvolution).mockResolvedValue({
    exercise_id: 1,
    activity_type: 'gym',
    weight_unit: 'kg',
    distance_unit: 'km',
    days: [
      {
        date,
        estimated_1rm: '70.0',
        weight: '60.0',
        volume: '300.0',
        reps: 5,
        distance: null,
        duration_seconds: null,
        volume_partial: false,
      },
    ],
  });
  open();
  fireEvent.press(await screen.findByRole('tab', { name: 'Evolution' }));
  fireEvent.press(await screen.findByRole('button', { name: `${date}, 70.0 kg` }));
  expect(
    screen.getByRole('button', { name: `${date}, 70.0 kg` }).props.accessibilityState.selected,
  ).toBe(true);
  fireEvent.press(screen.getByRole('button', { name: 'About Estimated strength (1RM)' }));
  expect(screen.getByText(/we do not know how close/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Close explanation' }));
  const metricSelector = within(screen.getByLabelText('Exercise metric'));
  fireEvent.press(metricSelector.getByRole('tab', { name: 'Weight' }));
  expect(
    metricSelector.getByRole('tab', { name: 'Weight' }).props.accessibilityState.selected,
  ).toBe(true);
  expect(
    screen.getByRole('button', { name: `${date}, 60.0 kg` }).props.accessibilityState.selected,
  ).toBe(false);
});

test('Spanish evolution translates metrics and explanation and supports metric and range changes', async () => {
  const date = new Date().toISOString().slice(0, 10);
  jest.mocked(trainingApi.exerciseEvolution).mockResolvedValue({
    exercise_id: 1,
    activity_type: 'gym',
    weight_unit: 'kg',
    distance_unit: 'km',
    days: [
      {
        date,
        estimated_1rm: '70.0',
        weight: '60.0',
        volume: '300.0',
        reps: 5,
        distance: null,
        duration_seconds: null,
        volume_partial: false,
      },
    ],
  });
  const view = openEvolutionInSpanish();

  const metrics = screen.getByLabelText('Métrica del ejercicio');
  const strength = within(metrics).getByRole('tab', { name: 'Fuerza estimada (1RM)' });
  expect(strength.props.accessibilityState.selected).toBe(true);
  fireEvent.press(await screen.findByRole('button', { name: `${date}, 70.0 kg` }));
  fireEvent.press(screen.getByRole('button', { name: 'Acerca de Fuerza estimada (1RM)' }));
  expect(
    screen.getByText(/no sabemos cuánto se acercó cada serie al esfuerzo máximo/i),
  ).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Cerrar explicación' }));

  const weight = within(metrics).getByRole('tab', { name: 'Peso' });
  fireEvent.press(weight);
  expect(weight.props.accessibilityState.selected).toBe(true);
  expect(
    screen.getByRole('button', { name: `${date}, 60.0 kg` }).props.accessibilityState.selected,
  ).toBe(false);

  const oneMonth = screen.getByRole('button', { name: '1 mes' });
  fireEvent.press(oneMonth);
  expect(oneMonth.props.accessibilityState.selected).toBe(true);
  expect(screen.getByRole('tab', { name: 'Repeticiones' })).toBeTruthy();
  await act(async () => view.unmount());
});

test('clamps UTC month boundaries and formats durations', () => {
  expect(rangeStart(new Date('2024-03-31T23:59:00Z'), 1)).toBe('2024-02-29');
  expect(rangeStart(new Date('2025-03-31T00:00:00Z'), 1)).toBe('2025-02-28');
  expect(duration(0)).toBe('0s');
  expect(duration(3720)).toBe('1h 2m');
});

test('retries evolution using imperial profile units', async () => {
  jest
    .mocked(getAccount)
    .mockResolvedValue({ profile: { measurement_system: 'imperial' } } as Awaited<
      ReturnType<typeof getAccount>
    >);
  jest
    .mocked(trainingApi.exerciseEvolution)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({
      exercise_id: 1,
      activity_type: 'gym',
      weight_unit: 'lb',
      distance_unit: 'mi',
      days: [],
    });
  open();
  fireEvent.press(await screen.findByRole('tab', { name: 'Evolution' }));
  fireEvent.press(await screen.findByText('Retry'));
  expect(
    await screen.findByText('No data in this period. No observations are available yet.'),
  ).toBeTruthy();
  expect(trainingApi.exerciseEvolution).toHaveBeenLastCalledWith(1, 'lb', 'mi', expect.anything());
  expect(screen.queryByRole('radio', { name: 'Imperial' })).toBeNull();
  expect(screen.queryByRole('radio', { name: 'Metric' })).toBeNull();
});

test('uses the same selectable tabs for details and evolution and clears a point on range change', async () => {
  const date = new Date().toISOString().slice(0, 10);
  jest.mocked(trainingApi.exerciseEvolution).mockResolvedValue({
    exercise_id: 1,
    activity_type: 'gym',
    weight_unit: 'kg',
    distance_unit: 'km',
    days: [
      {
        date,
        estimated_1rm: '53.3',
        weight: '40.0',
        volume: '400.0',
        reps: 10,
        distance: null,
        duration_seconds: null,
        volume_partial: false,
      },
    ],
  });
  open();
  const instructions = await screen.findByRole('tab', { name: 'Instructions' });
  expect(instructions.props.accessibilityState.selected).toBe(true);
  fireEvent.press(screen.getByRole('tab', { name: 'Evolution' }));
  expect(screen.getByRole('tab', { name: 'Evolution' }).props.accessibilityState.selected).toBe(
    true,
  );
  const point = await screen.findByRole('button', { name: `${date}, 53.3 kg` });
  fireEvent.press(point);
  expect(point.props.accessibilityState.selected).toBe(true);
  fireEvent.press(screen.getByRole('button', { name: '1 month' }));
  expect(
    screen.getByRole('button', { name: `${date}, 53.3 kg` }).props.accessibilityState.selected,
  ).toBe(false);
  expect(screen.getByRole('button', { name: '1 month' }).props.accessibilityState.selected).toBe(
    true,
  );
  expect(screen.queryByText('Show values')).toBeNull();
});

test('dismisses the metric explanation by dragging its handle down', async () => {
  open();
  fireEvent.press(await screen.findByRole('tab', { name: 'Evolution' }));
  fireEvent.press(await screen.findByRole('button', { name: 'About Estimated strength (1RM)' }));
  expect(screen.getByText(/we do not know how close/)).toBeTruthy();
  const handle = screen.getByTestId('evolution-info-grip');
  const touch = {
    touchActive: true,
    currentTimeStamp: 10,
    currentPageX: 0,
    currentPageY: 100,
    previousPageX: 0,
    previousPageY: 0,
  };
  const event = {
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: 10,
      touchBank: [touch],
    },
  };
  fireEvent(handle, 'responderGrant', event);
  fireEvent(handle, 'responderMove', event);
  fireEvent(handle, 'responderRelease', event);
  expect(screen.queryByText(/we do not know how close/)).toBeNull();
});
