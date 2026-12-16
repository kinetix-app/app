import {
  formatNotificationPayload,
  nextPendingExercise,
  resolveActiveNotificationView,
  resolveSetForSave,
  setPlaceholders,
} from '../sessionPresentation';
import type { SessionDraft } from '../sessionDraft';
import { exampleExercise } from './fixtures';

const bench = {
  ...exampleExercise,
  id: 1,
  name: 'Bench Press',
  image_url: 'https://cdn.kinetix.test/bench.png',
};

const squat = {
  ...exampleExercise,
  id: 2,
  name: 'Barbell Squat',
  image_url: 'https://cdn.kinetix.test/squat.png',
};

const run = {
  ...exampleExercise,
  id: 3,
  name: 'Treadmill Run',
  activity_type: 'cardio' as const,
  image_url: null,
};

function makeDraft(exercises: SessionDraft['exercises']): SessionDraft {
  return {
    version: 1,
    accountId: 1,
    clientId: '3e17c183-38a9-4b5c-b953-000000000001',
    startedAt: '2026-12-02T10:00:00.000Z',
    routineId: 10,
    name: 'Push Day',
    minimized: false,
    displayUnit: 'kg',
    exercises,
    frozen: null,
  };
}

describe('setPlaceholders', () => {
  test('matches strength placeholders with and without guidance', () => {
    expect(setPlaceholders(undefined, false, 'kg')).toEqual({ first: 'kg', second: 'reps' });
    expect(
      setPlaceholders({ weightKg: '60', reps: 10, distanceKm: null, durationSeconds: null }, false),
    ).toEqual({ first: '60.00', second: '10' });
    expect(
      setPlaceholders(
        { weightKg: '60', reps: null, distanceKm: null, durationSeconds: null },
        false,
      ),
    ).toEqual({ first: '60.00', second: 'reps' });
  });

  test('matches cardio placeholders including zero guidance', () => {
    expect(setPlaceholders(undefined, true)).toEqual({ first: 'km', second: 'mm:ss' });
    expect(
      setPlaceholders(
        { weightKg: null, reps: null, distanceKm: '5.25', durationSeconds: 1500 },
        true,
      ),
    ).toEqual({ first: '5.25', second: '00:25:00' });
    expect(
      setPlaceholders({ weightKg: null, reps: null, distanceKm: '0', durationSeconds: 0 }, true),
    ).toEqual({ first: '0', second: '00:00:00' });
  });
});

describe('resolveSetForSave', () => {
  test('autofills suggested strength values when inputs are empty', () => {
    const slot: SessionDraft['exercises'][number] = {
      id: 'slot-1',
      exercise: bench,
      guidance: [{ weightKg: '80', reps: 8, distanceKm: null, durationSeconds: null }],
      sets: [{ id: 'set-1', value: '', reps: '', unit: 'kg' }],
    };
    const resolved = resolveSetForSave(slot, 0);
    expect(resolved?.valid).toBe(true);
    expect(resolved?.target).toMatchObject({ value: '80.00', reps: '8', unit: 'kg' });
  });

  test('rejects strength sets without entered values or guidance', () => {
    const slot: SessionDraft['exercises'][number] = {
      id: 'slot-1',
      exercise: bench,
      guidance: [{ weightKg: null, reps: null, distanceKm: null, durationSeconds: null }],
      sets: [{ id: 'set-1', value: '', reps: '', unit: 'kg' }],
    };
    expect(resolveSetForSave(slot, 0)?.valid).toBe(false);
  });

  test('preserves cardio rule: guidance alone is not auto-saved without entered values', () => {
    const slot: SessionDraft['exercises'][number] = {
      id: 'slot-cardio',
      exercise: run,
      guidance: [{ weightKg: null, reps: null, distanceKm: '5', durationSeconds: 1500 }],
      sets: [{ id: 'set-c1', value: '', reps: '', unit: 'kg', distance: '' }],
    };
    expect(resolveSetForSave(slot, 0)?.valid).toBe(false);

    const filledSlot: SessionDraft['exercises'][number] = {
      ...slot,
      sets: [
        {
          id: 'set-c1',
          value: '',
          reps: '',
          unit: 'kg',
          distance: '5',
          hours: '0',
          minutes: '25',
          seconds: '0',
        },
      ],
    };
    expect(resolveSetForSave(filledSlot, 0)?.valid).toBe(true);
  });
});

describe('nextPendingExercise', () => {
  test('follows circular progression after completing an exercise', () => {
    const draft = makeDraft([
      {
        id: 'slot-1',
        exercise: bench,
        guidance: [],
        sets: [{ id: 's1', value: '60', reps: '10', unit: 'kg', saved: false }],
      },
      {
        id: 'slot-2',
        exercise: squat,
        guidance: [],
        sets: [{ id: 's2', value: '100', reps: '5', unit: 'kg', saved: true }],
      },
      {
        id: 'slot-3',
        exercise: run,
        guidance: [],
        sets: [{ id: 's3', value: '', reps: '', unit: 'kg', saved: false }],
      },
    ]);

    expect(nextPendingExercise(draft, 'slot-2')).toBe('slot-3');
    expect(nextPendingExercise(draft, 'slot-3')).toBe('slot-1');

    const allDone = makeDraft(
      draft.exercises.map((slot) => ({
        ...slot,
        sets: slot.sets.map((set) => ({ ...set, saved: true })),
      })),
    );
    expect(nextPendingExercise(allDone, 'slot-1')).toBeNull();
  });
});

describe('resolveActiveNotificationView and formatNotificationPayload', () => {
  test('formats empty session state in English and Spanish without save button', () => {
    const draft = makeDraft([]);
    const view = resolveActiveNotificationView(draft, null, null);
    expect(view.kind).toBe('empty');

    const enPayload = formatNotificationPayload(view, 'en');
    expect(enPayload).toMatchObject({
      mode: 'empty',
      startedAtMs: Date.parse('2026-12-02T10:00:00.000Z'),
      endedAtMs: null,
      statusText: 'Add an exercise to get started',
      canSaveSet: false,
      saveButtonLabel: null,
    });

    const esPayload = formatNotificationPayload(view, 'es');
    expect(esPayload.statusText).toBe('Añade un ejercicio para empezar');
    expect(esPayload.canSaveSet).toBe(false);
  });

  test('shows expanded exercise when expanded, or first pending exercise otherwise', () => {
    const draft = makeDraft([
      {
        id: 'slot-1',
        exercise: bench,
        guidance: [
          { weightKg: '60', reps: 10 },
          { weightKg: '65', reps: 8 },
        ],
        sets: [
          { id: 's1', value: '60.00', reps: '10', unit: 'kg', saved: true },
          { id: 's2', value: '', reps: '', unit: 'kg', saved: false },
        ],
      },
      {
        id: 'slot-2',
        exercise: squat,
        guidance: [{ weightKg: '100', reps: 5 }],
        sets: [{ id: 's3', value: '', reps: '', unit: 'kg', saved: false }],
      },
    ]);

    const defaultView = resolveActiveNotificationView(draft, null, null);
    const defaultEn = formatNotificationPayload(defaultView, 'en');
    expect(defaultEn).toMatchObject({
      mode: 'exercise_pending',
      exerciseName: 'Bench Press',
      exerciseImageUrl: 'https://cdn.kinetix.test/bench.png',
      setProgressText: 'Set 2 of 2',
      previousValuesText: '65.00 kg · 8 reps',
      slotId: 'slot-1',
      setId: 's2',
      canSaveSet: true,
      saveButtonLabel: 'Save set',
      statusText: null,
    });

    const defaultEs = formatNotificationPayload(defaultView, 'es');
    expect(defaultEs).toMatchObject({
      setProgressText: 'Serie 2 de 2',
      previousValuesText: '65.00 kg · 8 reps',
      saveButtonLabel: 'Guardar serie',
    });

    const expandedView = resolveActiveNotificationView(draft, 'slot-2', null);
    const expandedEn = formatNotificationPayload(expandedView, 'en');
    expect(expandedEn).toMatchObject({
      mode: 'exercise_pending',
      exerciseName: 'Barbell Squat',
      exerciseImageUrl: 'https://cdn.kinetix.test/squat.png',
      setProgressText: 'Set 1 of 1',
      previousValuesText: '100.00 kg · 5 reps',
      slotId: 'slot-2',
      setId: 's3',
      canSaveSet: true,
    });
  });

  test('disables save action when a pending set lacks saveable values or guidance', () => {
    const draft = makeDraft([
      {
        id: 'slot-1',
        exercise: bench,
        guidance: [{ weightKg: null, reps: null }],
        sets: [{ id: 's1', value: '', reps: '', unit: 'kg', saved: false }],
      },
    ]);

    const payload = formatNotificationPayload(
      resolveActiveNotificationView(draft, null, null),
      'en',
    );
    expect(payload).toMatchObject({
      mode: 'exercise_pending',
      setProgressText: 'Set 1 of 1',
      previousValuesText: 'kg · reps',
      canSaveSet: false,
      saveButtonLabel: null,
      statusText: 'Open app to enter values',
    });
  });

  test('shows last completed exercise without set info or save button when all exercises finish', () => {
    const draft = makeDraft([
      {
        id: 'slot-1',
        exercise: bench,
        guidance: [{ weightKg: '60', reps: 10 }],
        sets: [{ id: 's1', value: '60.00', reps: '10', unit: 'kg', saved: true }],
      },
      {
        id: 'slot-2',
        exercise: squat,
        guidance: [{ weightKg: '100', reps: 5 }],
        sets: [{ id: 's2', value: '100.00', reps: '5', unit: 'kg', saved: true }],
      },
    ]);

    // User finished slot-2 first and slot-1 last.
    const view = resolveActiveNotificationView(draft, null, 'slot-1');
    const enPayload = formatNotificationPayload(view, 'en');
    expect(enPayload).toMatchObject({
      mode: 'exercise_completed',
      exerciseName: 'Bench Press',
      exerciseImageUrl: 'https://cdn.kinetix.test/bench.png',
      setProgressText: null,
      previousValuesText: null,
      statusText: 'Exercise finished',
      canSaveSet: false,
      saveButtonLabel: null,
    });

    const esPayload = formatNotificationPayload(view, 'es');
    expect(esPayload.statusText).toBe('Ejercicio terminado');
  });

  test('freezes elapsed reference and disables saving while session is frozen or saving', () => {
    const draft = makeDraft([
      {
        id: 'slot-1',
        exercise: bench,
        guidance: [{ weightKg: '60', reps: 10 }],
        sets: [{ id: 's1', value: '', reps: '', unit: 'kg', saved: false }],
      },
    ]);

    const savingPayload = formatNotificationPayload(
      resolveActiveNotificationView(draft, null, null),
      'en',
      true,
    );
    expect(savingPayload.canSaveSet).toBe(false);
    expect(savingPayload.saveButtonLabel).toBeNull();
    expect(savingPayload.statusText).toBe('Saving set…');

    const frozenDraft: SessionDraft = {
      ...draft,
      frozen: {
        client_session_id: draft.clientId,
        routine_id: draft.routineId,
        started_at: draft.startedAt,
        ended_at: '2026-12-02T10:45:00.000Z',
        exercises: [],
      },
    };
    const frozenPayload = formatNotificationPayload(
      resolveActiveNotificationView(frozenDraft, null, null),
      'en',
    );
    expect(frozenPayload.endedAtMs).toBe(Date.parse('2026-12-02T10:45:00.000Z'));
    expect(frozenPayload.canSaveSet).toBe(false);
  });
});
