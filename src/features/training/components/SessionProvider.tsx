import { useLanguage } from '@/i18n/Language';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { trainingApi } from '../api';
import {
  createSessionDraft,
  emptyActualSet,
  draftSnapshot,
  freezeSession,
  restoreServerDraft,
  refreshDraftExercises,
  type SessionDraft,
  type SharedWorkoutSeed,
} from '../sessionDraft';
import { nextPendingExercise, resolveSetForSave } from '../sessionPresentation';
import { sessionStorage } from '../sessionStorage';
import { useWorkoutNotificationSync } from '../useWorkoutNotificationSync';
import { randomUUID } from 'expo-crypto';
import { type Routine, type ExerciseSummary } from '../schemas';

type Controller = {
  accountId: number;
  selected: string | null;
  setSelected: (id: string | null) => void;
  draft: SessionDraft | null;
  ready: boolean;
  pending: boolean;
  error: string;
  storageError: boolean;
  start: (routine?: Routine) => void;
  startShared: (seed: SharedWorkoutSeed) => Promise<boolean>;
  change: (edit: (draft: SessionDraft) => SessionDraft) => void;
  saveSet: (slotId: string, setId: string) => Promise<boolean>;
  sync: () => Promise<void>;
  finish: (updateRoutine?: boolean) => Promise<void>;
  recoverFrozen: () => Promise<void>;
  addExercise: (exercise: ExerciseSummary) => Promise<string | null>;
  discard: () => Promise<void>;
  retryStorage: () => Promise<void>;
  signOut: () => Promise<boolean>;
};
const SessionContext = createContext<Controller | null>(null);
export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('Session provider missing.');
  return value;
}
const sessionErrorText = {
  en: {
    restore: 'Could not restore your workout. Check your connection and retry.',
    storage: 'Could not save your workout on this device. Keep the app open and retry storage.',
    sync: 'Could not save the workout. Your changes are retained. Retry the tick or Sync workout.',
    setValues:
      'Enter valid distance and time, or a positive weight and repetitions, before saving this set.',
    previousSets: 'Could not load previous sets. Retry adding the exercise.',
    discard: 'Could not discard the workout. It is retained; try again.',
    incomplete: 'Complete every set before finishing.',
    finish: 'Could not finish the workout. Your results are retained. Retry Finish safely.',
    alreadyFinished: 'This workout may already be finished. Retry Finish to recover its result.',
    review: 'Review and save each set before finishing.',
    check: 'Could not check the workout. Retry when connected.',
  },
  es: {
    restore: 'No se pudo restaurar el entrenamiento. Comprueba la conexión e inténtalo de nuevo.',
    storage:
      'No se pudo guardar el entrenamiento en este dispositivo. Mantén la aplicación abierta e inténtalo de nuevo.',
    sync: 'No se pudo guardar el entrenamiento. Se han conservado tus cambios. Vuelve a marcar la serie o sincroniza el entrenamiento.',
    setValues:
      'Introduce una distancia y un tiempo válidos, o un peso y repeticiones positivos, antes de guardar la serie.',
    previousSets:
      'No se pudieron cargar las series anteriores. Intenta añadir el ejercicio de nuevo.',
    discard: 'No se pudo descartar el entrenamiento. Se ha conservado. Inténtalo de nuevo.',
    incomplete: 'Completa todas las series antes de finalizar.',
    finish:
      'No se pudo finalizar el entrenamiento. Se han conservado tus resultados. Intenta finalizarlo de nuevo.',
    alreadyFinished:
      'Es posible que el entrenamiento ya haya finalizado. Intenta finalizarlo de nuevo para recuperar el resultado.',
    review: 'Revisa y guarda cada serie antes de finalizar.',
    check: 'No se pudo comprobar el entrenamiento. Inténtalo cuando tengas conexión.',
  },
} as const;

export function SessionProvider({
  accountId,
  onSignOut,
  onFinished,
  children,
}: React.PropsWithChildren<{
  accountId: number;
  onSignOut: () => void;
  /** Called with the completed session ID once Finish is confirmed by the backend. */
  onFinished?: (sessionId: number) => void;
}>) {
  const cache = useQueryClient();
  const finishedListener = useRef(onFinished);
  useEffect(() => {
    finishedListener.current = onFinished;
  }, [onFinished]);
  const [draft, setDraft] = useState<SessionDraft | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lastCompletedSlotId, setLastCompletedSlotId] = useState<string | null>(null);
  const current = useRef<SessionDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const closing = useRef(false);
  const request = useRef<AbortController | null>(null);
  const [error, setError] = useState<keyof typeof sessionErrorText.en | ''>('');
  const language = useLanguage();
  const errorMessage = error ? sessionErrorText[language][error] : '';
  const [storageError, setStorageError] = useState(false);
  const install = useCallback((value: SessionDraft | null) => {
    current.current = value;
    setDraft(value);
    if (!value) {
      setSelected(null);
      setLastCompletedSlotId(null);
    } else {
      setSelected((prev) =>
        prev && value.exercises.some((slot) => slot.id === prev) ? prev : null,
      );
      setLastCompletedSlotId((prev) =>
        prev && value.exercises.some((slot) => slot.id === prev) ? prev : null,
      );
    }
  }, []);
  const restore = useCallback(
    async (signal?: AbortSignal) => {
      const local = await sessionStorage.load(accountId);
      const server = await trainingApi.draft(signal);
      let value = null;
      if (server) {
        value = await restoreServerDraft(accountId, server, local, (id) =>
          trainingApi.exercise(id, signal),
        );
      } else if (local) {
        value = await refreshDraftExercises(local, (id) => trainingApi.exercise(id, signal));
      }
      if (!alive.current || signal?.aborted) return;
      install(value);
      setReady(true);
      setStorageError(false);
      setError('');
    },
    [accountId, install],
  );
  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    request.current = controller;
    void restore(controller.signal).catch(() => {
      if (alive.current && !controller.signal.aborted) {
        setStorageError(true);
        setError('restore');
      }
    });
    return () => {
      alive.current = false;
      controller.abort();
      request.current?.abort();
      current.current = null;
    };
    // Account boundary owns restoration; draft edits must not trigger a new hydration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId]);
  const showStorageError = useCallback(() => {
    if (alive.current) {
      setStorageError(true);
      setError('storage');
    }
  }, []);
  const change = useCallback(
    (edit: (draft: SessionDraft) => SessionDraft) => {
      const previous = current.current;
      if (!previous || closing.current || busy.current) return;
      const next = edit(previous);
      if (
        previous.frozen &&
        (next.exercises !== previous.exercises || next.frozen !== previous.frozen)
      )
        return;
      // Any changed result becomes unsaved, even if a caller forgets to clear the tick.
      const normalized = {
        ...next,
        exercises: next.exercises.map((slot) => ({
          ...slot,
          sets: slot.sets.map((set) => {
            const old = previous.exercises
              .find((value) => value.id === slot.id)
              ?.sets.find((value) => value.id === set.id);
            return old &&
              (old.value !== set.value ||
                old.reps !== set.reps ||
                old.unit !== set.unit ||
                old.distance !== set.distance ||
                old.hours !== set.hours ||
                old.minutes !== set.minutes ||
                old.seconds !== set.seconds)
              ? { ...set, saved: false }
              : set;
          }),
        })),
      };
      install(normalized);
      void sessionStorage.save(normalized).catch(showStorageError);
    },
    [install, showStorageError],
  );
  const persist = useCallback(
    async (value: SessionDraft, savedOnly = false) => {
      await trainingApi.saveDraft(
        value.clientId,
        draftSnapshot(value, savedOnly),
        request.current?.signal,
      );
      if (!alive.current || closing.current) return;
      const confirmed = {
        ...value,
        exercises: value.exercises.map((slot) => ({
          ...slot,
          sets: slot.sets.map((set) =>
            set.saved
              ? {
                  ...set,
                  drafted: undefined,
                  confirmed: {
                    value: set.value,
                    reps: set.reps,
                    unit: set.unit,
                    ...(set.distance !== undefined
                      ? {
                          distance: set.distance,
                          hours: set.hours,
                          minutes: set.minutes,
                          seconds: set.seconds,
                        }
                      : {}),
                  },
                }
              : set,
          ),
        })),
      };
      install(confirmed);
      await sessionStorage.save(confirmed);
    },
    [install],
  );
  const syncValue = useCallback(
    async (value: SessionDraft) => {
      if (busy.current || closing.current || value.frozen) return false;
      busy.current = true;
      setPending(true);
      setError('');
      request.current = new AbortController();
      try {
        await persist(value);
        return alive.current && !closing.current;
      } catch {
        if (alive.current && !closing.current) setError('sync');
        return false;
      } finally {
        busy.current = false;
        if (alive.current) setPending(false);
      }
    },
    [persist],
  );
  const start = useCallback(
    (routine?: Routine) => {
      if (!ready || closing.current || busy.current || (storageError && !current.current)) return;
      if (current.current) return;
      const value = createSessionDraft(accountId, routine);
      install(value);
      void sessionStorage.save(value).catch(showStorageError);
      void syncValue(value);
    },
    [ready, storageError, accountId, install, showStorageError, syncValue],
  );
  const startShared = useCallback(
    async (seed: SharedWorkoutSeed) => {
      if (!ready || closing.current || busy.current || storageError || current.current)
        return false;
      const value = createSessionDraft(accountId, seed);
      const started = await syncValue(value);
      if (!started && alive.current && !closing.current && !current.current) {
        // Another device may have started a workout, or this request's reply may be lost.
        await restore(request.current?.signal).catch(() => {});
      }
      return started;
    },
    [accountId, ready, restore, storageError, syncValue],
  );
  const sync = useCallback(async () => {
    if (current.current) await syncValue(current.current);
  }, [syncValue]);
  const saveSet = useCallback(
    async (slotId: string, setId: string) => {
      const value = current.current;
      if (!value || value.frozen || busy.current) return false;
      const slot = value.exercises.find((slot) => slot.id === slotId);
      const index = slot?.sets.findIndex((set) => set.id === setId) ?? -1;
      const resolution = slot && index >= 0 ? resolveSetForSave(slot, index) : null;
      if (!slot || !resolution) return false;
      const { original, target, valid } = resolution;
      if (!valid) {
        setError('setValues');
        return false;
      }
      if (target.value !== original.value || target.reps !== original.reps) {
        change((draft) => ({
          ...draft,
          exercises: draft.exercises.map((slot) =>
            slot.id === slotId
              ? { ...slot, sets: slot.sets.map((set) => (set.id === setId ? target : set)) }
              : slot,
          ),
        }));
      }
      const completesExercise =
        !original.saved && slot.sets.every((set) => set.id === setId || set.saved);
      const saved = await syncValue({
        ...value,
        exercises: value.exercises.map((slot) =>
          slot.id !== slotId
            ? slot
            : {
                ...slot,
                sets: slot.sets.map((set) =>
                  set.id === setId
                    ? {
                        ...target,
                        saved: !target.saved,
                        ...(target.saved
                          ? {
                              confirmed: undefined,
                              drafted: {
                                value: set.value,
                                reps: set.reps,
                                unit: set.unit,
                                ...(set.distance !== undefined
                                  ? {
                                      ...(set.distance !== undefined
                                        ? {
                                            distance: set.distance,
                                            hours: set.hours,
                                            minutes: set.minutes,
                                            seconds: set.seconds,
                                          }
                                        : {}),
                                    }
                                  : {}),
                              },
                            }
                          : {}),
                      }
                    : set,
                ),
              },
        ),
      });
      if (saved && completesExercise) {
        setLastCompletedSlotId(slotId);
        setSelected(nextPendingExercise(value, slotId));
      }
      return saved;
    },
    [change, syncValue],
  );
  const addExercise = useCallback(
    async (exercise: ExerciseSummary): Promise<string | null> => {
      const value = current.current;
      if (
        !value ||
        value.frozen ||
        busy.current ||
        closing.current ||
        value.exercises.length >= 500
      )
        return null;
      busy.current = true;
      setPending(true);
      setError('');
      try {
        const configuration = await cache.query({
          queryKey: ['training', accountId, 'exercise-configuration', exercise.id, 'kg'],
          queryFn: ({ signal }) => trainingApi.lastConfiguration(exercise.id, signal),
          staleTime: 0,
          retry: false,
        });
        if (!alive.current || closing.current || current.current?.clientId !== value.clientId)
          return null;
        const id = randomUUID();
        const next = {
          ...value,
          exercises: [
            ...value.exercises,
            {
              id,
              exercise,
              guidance: configuration.sets.map((set) => ({
                reps: set.reps,
                weightKg: set.weight_kg,
                durationSeconds: set.duration_seconds,
                distanceKm: set.distance_km,
              })),
              sets: (configuration.sets.length ? configuration.sets : [null]).map(() =>
                emptyActualSet('kg'),
              ),
            },
          ],
        };
        install(next);
        try {
          await sessionStorage.save(next);
        } catch {
          showStorageError();
        }
        return id;
      } catch {
        if (alive.current && !closing.current) setError('previousSets');
        return null;
      } finally {
        busy.current = false;
        if (alive.current) setPending(false);
      }
    },
    [accountId, cache, install, showStorageError],
  );
  const retryStorage = useCallback(async () => {
    try {
      if (!ready) await restore();
      else if (current.current) await sessionStorage.save(current.current);
      else await sessionStorage.clear(accountId);
      if (alive.current) {
        setStorageError(false);
        setError('');
      }
    } catch {
      showStorageError();
    }
  }, [ready, accountId, restore, showStorageError]);
  const discard = useCallback(async () => {
    if (busy.current || current.current?.frozen) return;
    busy.current = true;
    setPending(true);
    request.current = new AbortController();
    try {
      if (current.current)
        await trainingApi.discardDraft(current.current.clientId, request.current.signal);
      else {
        const server = await trainingApi.draft(request.current.signal);
        if (server)
          await trainingApi.discardDraft(server.client_session_id, request.current.signal);
      }
      await sessionStorage.clear(accountId);
      if (alive.current) {
        install(null);
        setError('');
        setStorageError(false);
        setReady(true);
      }
    } catch {
      if (alive.current) setError('discard');
    } finally {
      busy.current = false;
      if (alive.current) setPending(false);
    }
  }, [accountId, install]);
  const finish = useCallback(
    async (updateRoutine = false) => {
      const value = current.current;
      if (!value || busy.current || closing.current || storageError) return;
      let frozen;
      try {
        frozen = freezeSession(value);
      } catch {
        setError('incomplete');
        return;
      }
      busy.current = true;
      setPending(true);
      setError('');
      request.current = new AbortController();
      try {
        // Sync structure first. Once frozen, retries call finish only: completed drafts cannot be edited.
        if (!value.frozen) await persist(value, true);
        if (!alive.current || closing.current) return;
        const snapshot = {
          ...value,
          frozen,
          updateRoutine: value.frozen ? (value.updateRoutine ?? false) : updateRoutine,
        };
        await sessionStorage.save(snapshot);
        install(snapshot);
        const completed = await trainingApi.finishDraft(
          value.clientId,
          frozen.ended_at,
          request.current.signal,
          snapshot.updateRoutine,
        );
        if (!alive.current || closing.current) return;
        await sessionStorage.clear(accountId);
        if (!alive.current) return;
        install(null);
        await Promise.all([
          cache.invalidateQueries({ queryKey: ['training', accountId] }),
          cache.invalidateQueries({ queryKey: ['leagues', accountId] }),
        ]);
        if (completed?.id) finishedListener.current?.(completed.id);
      } catch {
        if (alive.current && !closing.current) setError('finish');
      } finally {
        busy.current = false;
        if (alive.current) setPending(false);
      }
    },
    [storageError, accountId, persist, install, cache],
  );
  const recoverFrozen = useCallback(async () => {
    const value = current.current;
    if (!value?.frozen || busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const server = await trainingApi.draft();
      if (server?.client_session_id !== value.clientId) {
        setError('alreadyFinished');
        return;
      }
      const unlocked = {
        ...value,
        frozen: null,
        exercises: value.exercises.map((slot) => ({
          ...slot,
          sets: slot.sets.map((set) => ({
            ...set,
            saved: false,
            confirmed: undefined,
            drafted: undefined,
          })),
        })),
      };
      await sessionStorage.save(unlocked);
      install(unlocked);
      setError('review');
    } catch {
      setError('check');
    } finally {
      busy.current = false;
      if (alive.current) setPending(false);
    }
  }, [install]);
  const signOut = useCallback(async () => {
    if (closing.current) return false;
    closing.current = true;
    request.current?.abort();
    try {
      await sessionStorage.clear(accountId);
      if (alive.current) {
        install(null);
        onSignOut();
        return true;
      }
      return false;
    } catch {
      closing.current = false;
      showStorageError();
      return false;
    }
  }, [accountId, onSignOut, install, showStorageError]);
  useWorkoutNotificationSync({
    draft,
    selectedSlotId: selected,
    lastCompletedSlotId,
    language,
    pending,
    saveSet,
  });
  const value = useMemo(
    () => ({
      accountId,
      selected,
      setSelected,
      draft,
      ready,
      pending,
      error: errorMessage,
      storageError,
      start,
      startShared,
      change,
      saveSet,
      sync,
      finish,
      recoverFrozen,
      addExercise,
      discard,
      retryStorage,
      signOut,
    }),
    [
      accountId,
      selected,
      draft,
      ready,
      pending,
      errorMessage,
      storageError,
      start,
      startShared,
      change,
      saveSet,
      sync,
      finish,
      recoverFrozen,
      addExercise,
      discard,
      retryStorage,
      signOut,
    ],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
