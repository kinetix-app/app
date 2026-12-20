import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageProvider } from '@/i18n/Language';
import { nutritionApi } from '../api';
import { NutritionGoalRecommendation } from '../components/NutritionGoalRecommendation';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('@expo/vector-icons/Ionicons', () => 'Icon');
jest.mock('../components/NutritionGoalEditor', () => ({
  NutritionGoalEditor: ({ embedded }: { embedded?: boolean }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{embedded ? 'Custom editor embedded' : 'Custom editor standalone'}</Text>;
  },
}));
jest.mock('../api', () => ({
  nutritionApi: {
    recommendation: jest.fn(),
    goal: jest.fn(),
    createGoal: jest.fn(),
    updateGoal: jest.fn(),
  },
}));

const goal = { calories: 2400, protein: 128, carbohydrates: 292, fats: 80 };
const suggestion = {
  version: 'mifflin_v1',
  available: true,
  reason: null,
  missing_fields: [],
  objective: 'build_muscle' as const,
  bmr: 1780,
  maintenance_calories: 2182,
  activity_factor: 1.2,
  adjustment_percent: 10,
  protein_per_kg: 1.6,
  goal,
};

function open(language: 'en' | 'es' = 'en') {
  const onClose = jest.fn();
  render(
    <LanguageProvider language={language}>
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false, gcTime: 0 },
              mutations: { retry: false, gcTime: 0 },
            },
          })
        }
      >
        <NutritionGoalRecommendation accountId={1} onClose={onClose} />
      </QueryClientProvider>
    </LanguageProvider>,
  );
  return onClose;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(nutritionApi.recommendation).mockResolvedValue(suggestion);
  jest.mocked(nutritionApi.goal).mockResolvedValue(null);
});

test.each([
  [2200, 'Current: 2,200 kcal (+200 kcal)'],
  [2600, 'Current: 2,600 kcal (-200 kcal)'],
  [2400, 'Current: 2,400 kcal · Matches'],
])(
  'compares the suggestion with a saved %s kcal target in a compact pill',
  async (calories, pill) => {
    jest.mocked(nutritionApi.goal).mockResolvedValue({
      ...goal,
      calories,
      id: 1,
      user_id: 1,
      objective: 'build_muscle',
    });
    open();
    expect(await screen.findByText(pill)).toBeTruthy();
    expect(screen.getByTestId('macro-distribution-bar')).toBeTruthy();
    expect(nutritionApi.updateGoal).not.toHaveBeenCalled();
  },
);

test('existing targets are updated only on acceptance and failed saves keep the preview', async () => {
  jest
    .mocked(nutritionApi.goal)
    .mockResolvedValue({ ...goal, id: 1, user_id: 1, objective: 'lose_fat' });
  jest.mocked(nutritionApi.updateGoal).mockRejectedValue(new Error('Offline'));
  const close = open();
  await screen.findByText('2,400');
  expect(nutritionApi.updateGoal).not.toHaveBeenCalled();
  fireEvent(
    screen.getByLabelText('This adult estimate is appropriate for me'),
    'valueChange',
    true,
  );
  fireEvent.press(screen.getByRole('button', { name: 'Accept suggestion' }));
  await screen.findByText('Could not save your goal. Try again.');
  expect(close).not.toHaveBeenCalled();
  expect(nutritionApi.updateGoal).toHaveBeenCalledWith(goal);
});

test('preview is read-only until explicit acceptance, opens health disclaimer modal, and saves suggested values', async () => {
  jest
    .mocked(nutritionApi.createGoal)
    .mockResolvedValue({ ...goal, id: 1, user_id: 1, objective: 'build_muscle' });
  const close = open();
  expect(await screen.findByText('2,400')).toBeTruthy();
  expect(screen.getByText('128g')).toBeTruthy();
  expect(screen.getByText('292g')).toBeTruthy();
  expect(screen.getByText('80g')).toBeTruthy();
  expect(screen.getByText('Build muscle')).toBeTruthy();
  expect(screen.getByText('Sedentary · +10% TDEE')).toBeTruthy();
  expect(nutritionApi.createGoal).not.toHaveBeenCalled();

  fireEvent.press(screen.getByLabelText('Health disclaimer details'));
  expect(
    await screen.findByText('A starting estimate. Review your progress in 2–4 weeks.'),
  ).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Got it' }));

  fireEvent(
    screen.getByLabelText('This adult estimate is appropriate for me'),
    'valueChange',
    true,
  );
  fireEvent.press(screen.getByRole('button', { name: 'Accept suggestion' }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(nutritionApi.createGoal).toHaveBeenCalledWith(goal);
});

test('switches cleanly between Recommended and Custom tabs without nested headers', async () => {
  open();
  await screen.findByText('2,400');
  fireEvent.press(screen.getByRole('tab', { name: 'Custom' }));
  expect(await screen.findByText('Custom editor embedded')).toBeTruthy();
  fireEvent.press(screen.getByRole('tab', { name: 'Recommended' }));
  expect(await screen.findByText('2,400')).toBeTruthy();
});

test('unavailable estimates explain missing inputs and allow switching to Custom tab', async () => {
  jest.mocked(nutritionApi.recommendation).mockResolvedValue({
    ...suggestion,
    available: false,
    goal: null,
    reason: 'Complete your profile.',
    missing_fields: ['activity_level'],
  });
  open();
  await screen.findByText('Complete your profile.');
  expect(screen.queryByRole('button', { name: 'Accept suggestion' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Enter manually' }));
  expect(await screen.findByText('Custom editor embedded')).toBeTruthy();
  expect(nutritionApi.createGoal).not.toHaveBeenCalled();
});

test('uses stable reason codes for Spanish unavailable recommendations', async () => {
  jest.mocked(nutritionApi.recommendation).mockResolvedValue({
    ...suggestion,
    available: false,
    goal: null,
    reason: 'Changed server wording',
    reason_code: 'underage',
  });
  open('es');
  expect(
    await screen.findByText(
      'Las sugerencias automáticas están disponibles para mayores de 18 años.',
    ),
  ).toBeTruthy();
});

test('shows a Spanish load failure and recovers through retry', async () => {
  jest
    .mocked(nutritionApi.recommendation)
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce(suggestion);

  open('es');
  expect(await screen.findByText('No se pudo cargar tu sugerencia.')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByText('2,400')).toBeTruthy();
  expect(screen.getByText('kcal/día')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Aceptar sugerencia' })).toBeTruthy();
  expect(nutritionApi.recommendation).toHaveBeenCalledTimes(2);
});
