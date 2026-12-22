import { apiClient } from '@/services/apiClient';
import { trainingApi } from '../api';
import { exampleExercise, exampleRoutine } from './fixtures';
import {
  completedSessionSchema,
  exerciseBookmarkSchema,
  exercisePageSchema,
  exerciseSchema,
  routineInputSchema,
  routineSchema,
  sessionUpdateSchema,
} from '../schemas';

jest.mock('@/config/environment', () => ({
  getApiBaseUrl: () => 'https://api.example',
  getAuthMode: () => 'basic',
}));

test('uses actual routine contracts and preserves stable slot IDs and decimal strings', async () => {
  const patch = jest.spyOn(apiClient, 'patch').mockResolvedValue(exampleRoutine);
  const input = {
    name: ' Push ',
    exercises: [{ id: 20, exercise_id: 1, sets: [{ reps: 8, weight_kg: '80.25' }] }],
  };
  await trainingApi.save(input, 10);
  expect(patch).toHaveBeenCalledWith(
    '/api/v1/routines/10',
    { ...input, name: 'Push' },
    { schema: routineSchema },
  );
  expect(routineSchema.parse(exampleRoutine).exercises[0].default_sets[0].weight_kg).toBe('80.00');
  patch.mockRestore();
});

test('filter is encoded and omission requests all accessible exercises', async () => {
  const get = jest
    .spyOn(apiClient, 'get')
    .mockResolvedValue({ items: [exampleExercise], limit: 20, offset: 0 });
  await trainingApi.exercises([], 0);
  expect(get.mock.calls[0][0]).toBe('/api/v1/exercises?limit=20&offset=0');
  await trainingApi.exercises([' CHEST & BACK '], 20);
  expect(get.mock.calls[1][0]).toBe(
    '/api/v1/exercises?limit=20&offset=20&body_part=CHEST%20%26%20BACK',
  );
  get.mockRestore();
});

test.each(['-1', 'NaN', 'Infinity', '', '1.0000001', '1000000'])(
  'rejects invalid planned kg input %s',
  (weight_kg) => {
    expect(() =>
      routineInputSchema.parse({
        name: 'Push',
        exercises: [{ exercise_id: 1, sets: [{ reps: 8, weight_kg }] }],
      }),
    ).toThrow();
  },
);

test('uses projected summaries and encodes a combined name/body-part search', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue({ items: [], limit: 20, offset: 0 });
  await trainingApi.exercises(['CHEST'], 0, undefined, ' Press & fly ');
  expect(get.mock.calls[0][0]).toBe(
    '/api/v1/exercises?limit=20&offset=0&body_part=CHEST&name=Press%20%26%20fly',
  );
  await trainingApi.routines(0, undefined, ' Push ');
  expect(get.mock.calls[1][0]).toBe('/api/v1/routines?limit=20&offset=0&name=Push');
  await trainingApi.bodyParts();
  expect(get.mock.calls[2][0]).toBe('/api/v1/exercises/body-parts');
  get.mockRestore();
});

test('accepts compact catalogue summaries while requiring instructions in the detail contract', () => {
  const summary = {
    id: 1,
    name: 'Bench press',
    activity_type: 'gym',
    body_parts: ['CHEST'],
    target_muscles: ['PECTORALIS'],
    equipments: ['BARBELL'],
    image_url: null,
    bookmarked: false,
    is_custom: false,
    form_check: true,
  };
  expect(exercisePageSchema.parse({ items: [summary], limit: 20, offset: 0 }).items).toEqual([
    summary,
  ]);
  // Older API responses without the flag read as not analysable.
  const { form_check: _flag, ...withoutFlag } = summary;
  expect(exercisePageSchema.parse({ items: [withoutFlag], limit: 20, offset: 0 }).items).toEqual([
    { ...summary, form_check: false },
  ]);
  expect(() => exerciseSchema.parse(summary)).toThrow();
});

test('encodes multiple body parts as repeated parameters, deduplicated', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue({ items: [], limit: 20, offset: 0 });
  await trainingApi.exercises(['CHEST', 'BACK', 'CHEST'], 0);
  expect(get.mock.calls[0][0]).toBe(
    '/api/v1/exercises?limit=20&offset=0&body_part=BACK&body_part=CHEST',
  );
  get.mockRestore();
});

test('canonical weight validation accepts pound values within kg bounds and rejects excessive measurements', () => {
  expect(
    routineInputSchema.safeParse({
      name: 'Push',
      exercises: [
        { exercise_id: 1, sets: [{ reps: 8, weight: { value: '2000000', unit: 'lb' } }] },
      ],
    }).success,
  ).toBe(true);
  expect(
    routineInputSchema.safeParse({
      name: 'Push',
      exercises: [
        { exercise_id: 1, sets: [{ reps: 8, weight: { value: '3000000', unit: 'lb' } }] },
      ],
    }).success,
  ).toBe(false);
});

test('rejects ambiguous planned weight inputs instead of stripping one measurement', () => {
  expect(
    routineInputSchema.safeParse({
      name: 'Push',
      exercises: [
        {
          exercise_id: 1,
          sets: [{ reps: 8, weight_kg: '45.359237', weight: { value: '100', unit: 'lb' } }],
        },
      ],
    }).success,
  ).toBe(false);
});

test('routine metadata and private cover paths are validated, and notes support clearing', () => {
  expect(
    routineSchema.parse({ ...exampleRoutine, image_url: '/api/v1/routines/10/picture?v=abc123' })
      .exercise_count,
  ).toBe(1);
  expect(() =>
    routineSchema.parse({ ...exampleRoutine, image_url: 'https://external.example/picture' }),
  ).toThrow();
  expect(() =>
    routineSchema.parse({ ...exampleRoutine, last_performed_at: '2026-11-03' }),
  ).toThrow();
  expect(() =>
    routineInputSchema.parse({
      name: 'Push',
      notes: 'a'.repeat(1001),
      exercises: [{ exercise_id: 1 }],
    }),
  ).toThrow();
  expect(
    routineInputSchema.parse({ name: 'Push', notes: null, exercises: [{ exercise_id: 1 }] }).notes,
  ).toBeNull();
});

test('creates routines through a single multipart request containing content and optional file', async () => {
  const post = jest.spyOn(apiClient, 'postMultipart').mockResolvedValue(exampleRoutine);
  const jsonPost = jest.spyOn(apiClient, 'post');
  const form = new FormData();
  form.append('content', JSON.stringify({ name: 'Push', exercises: [{ exercise_id: 1 }] }));
  await trainingApi.create(form);
  expect(post).toHaveBeenCalledWith('/api/v1/routines', form, { schema: routineSchema });
  expect(jsonPost).not.toHaveBeenCalled();
  post.mockRestore();
  jsonPost.mockRestore();
});

test('encodes bookmarked exercise filter and toggles bookmarks with confirmed contracts', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue({ items: [], limit: 20, offset: 0 });
  const put = jest.spyOn(apiClient, 'put').mockResolvedValue({ exercise_id: 1, bookmarked: true });
  const del = jest
    .spyOn(apiClient, 'delete')
    .mockResolvedValue({ exercise_id: 1, bookmarked: false });

  await trainingApi.exercises(['CHEST'], 0, undefined, 'Bench', 'gym', true);
  expect(get).toHaveBeenCalledWith(
    '/api/v1/exercises?limit=20&offset=0&body_part=CHEST&name=Bench&activity_type=gym&bookmarked=true',
    { schema: exercisePageSchema, signal: undefined },
  );
  await trainingApi.exercises([], 0, undefined, '', '', false);
  expect(get).toHaveBeenLastCalledWith('/api/v1/exercises?limit=20&offset=0&bookmarked=false', {
    schema: exercisePageSchema,
    signal: undefined,
  });

  await trainingApi.bookmarkExercise(1);
  expect(put).toHaveBeenCalledWith('/api/v1/exercises/1/bookmark', undefined, {
    schema: exerciseBookmarkSchema,
  });
  await trainingApi.unbookmarkExercise(1);
  expect(del).toHaveBeenCalledWith('/api/v1/exercises/1/bookmark', {
    schema: exerciseBookmarkSchema,
  });

  get.mockRestore();
  put.mockRestore();
  del.mockRestore();
});

test('encodes origin filter and calls custom exercise CRUD endpoints', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue({ items: [], limit: 20, offset: 0 });
  const post = jest
    .spyOn(apiClient, 'postMultipart')
    .mockResolvedValue({ ...exampleExercise, id: 99, is_custom: true });
  const patch = jest
    .spyOn(apiClient, 'patchMultipart')
    .mockResolvedValue({ ...exampleExercise, id: 99, name: 'Updated', is_custom: true });
  const del = jest.spyOn(apiClient, 'delete').mockResolvedValue(undefined);

  await trainingApi.exercises([], 0, undefined, '', '', undefined, 'custom');
  expect(get).toHaveBeenCalledWith('/api/v1/exercises?limit=20&offset=0&origin=custom', {
    schema: exercisePageSchema,
    signal: undefined,
  });

  await trainingApi.exercises([], 0, undefined, '', '', undefined, undefined, true);
  expect(get).toHaveBeenLastCalledWith('/api/v1/exercises?limit=20&offset=0&form_check=true', {
    schema: exercisePageSchema,
    signal: undefined,
  });

  const form = new FormData();
  form.append('content', JSON.stringify({ name: 'Split Squat', activity_type: 'gym' }));
  await trainingApi.createExercise(form);
  expect(post).toHaveBeenCalledWith('/api/v1/exercises', form, { schema: exerciseSchema });

  await trainingApi.updateExercise(99, form);
  expect(patch).toHaveBeenCalledWith('/api/v1/exercises/99', form, { schema: exerciseSchema });

  await trainingApi.deleteExercise(99);
  expect(del).toHaveBeenCalledWith('/api/v1/exercises/99');

  get.mockRestore();
  post.mockRestore();
  patch.mockRestore();
  del.mockRestore();
});

test('updates completed sessions through PATCH and enforces at least one recorded set', async () => {
  const completed = {
    id: 42,
    client_session_id: null,
    routine_id: null,
    title: 'Upper Body',
    activity_type: 'gym',
    state: 'completed' as const,
    started_at: '2026-11-18T10:00:00Z',
    ended_at: '2026-11-18T11:00:00Z',
    total_reps: 8,
    total_volume_kg: '640.00',
    has_closed_league_round: true,
    exercises: [],
  };
  const patch = jest.spyOn(apiClient, 'patch').mockResolvedValue(completed);
  const input = {
    title: ' Upper Body ',
    exercises: [{ exercise_id: 1, sets: [{ reps: 8, weight_kg: '80.00' }] }],
  };
  const result = await trainingApi.updateSession(42, input, 'kg');
  expect(patch).toHaveBeenCalledWith(
    '/api/v1/sessions/42?weight_unit=kg',
    { title: 'Upper Body', exercises: input.exercises },
    { schema: completedSessionSchema },
  );
  expect(result.has_closed_league_round).toBe(true);
  expect(
    sessionUpdateSchema.safeParse({ title: 'Empty', exercises: [{ exercise_id: 1, sets: [] }] })
      .success,
  ).toBe(false);
  expect(sessionUpdateSchema.safeParse({ title: 'Empty', exercises: [] }).success).toBe(false);
  patch.mockRestore();
});
