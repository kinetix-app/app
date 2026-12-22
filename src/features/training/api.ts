import { apiClient } from '@/services/apiClient';
import {
  exerciseConfigurationSchema,
  exerciseHistoryPageSchema,
  exerciseEvolutionSchema,
  draftSnapshotSchema,
  serverDraftSchema,
  type DraftSnapshot,
  completionInputSchema,
  completedSessionSchema,
  sessionPageSchema,
  sessionUpdateSchema,
  type CompletionInput,
  type SessionUpdateInput,
  type WeightUnit,
  exercisePageSchema,
  exerciseBookmarkSchema,
  exerciseSchema,
  bodyPartsSchema,
  routineInputSchema,
  routinePageSchema,
  routineSchema,
  type RoutineInput,
} from './schemas';

export const trainingApi = {
  removeRoutine: (id: number) => apiClient.delete(`/api/v1/routines/${id}`),
  uploadPicture: (id: number, form: FormData) =>
    apiClient.postMultipart(`/api/v1/routines/${id}/picture`, form, { schema: routineSchema }),
  removePicture: (id: number) =>
    apiClient.delete(`/api/v1/routines/${id}/picture`, { schema: routineSchema }),
  picture: (path: string, signal?: AbortSignal) => apiClient.getBlob(path, { signal }),
  draft: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/session-drafts', { schema: serverDraftSchema.nullable(), signal }),
  saveDraft: (id: string, input: DraftSnapshot, signal?: AbortSignal) =>
    apiClient.put(`/api/v1/session-drafts/${id}`, draftSnapshotSchema.parse(input), {
      schema: serverDraftSchema,
      signal,
    }),
  discardDraft: (id: string, signal?: AbortSignal) =>
    apiClient.delete(`/api/v1/session-drafts/${id}`, { signal }),
  finishDraft: (id: string, endedAt: string, signal?: AbortSignal, updateRoutine = false) =>
    apiClient.post(
      `/api/v1/session-drafts/${id}/finish`,
      { ended_at: endedAt, update_routine: updateRoutine },
      { schema: completedSessionSchema, signal },
    ),
  complete: (input: CompletionInput, signal?: AbortSignal) =>
    apiClient.post('/api/v1/sessions', completionInputSchema.parse(input), {
      schema: completedSessionSchema,
      signal,
    }),
  sessions: (offset: number, unit: WeightUnit, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/sessions?limit=50&offset=${offset}&weight_unit=${unit}`, {
      schema: sessionPageSchema,
      signal,
    }),
  session: (id: number, unit: WeightUnit, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/sessions/${id}?weight_unit=${unit}`, {
      schema: completedSessionSchema,
      signal,
    }),
  updateSession: (id: number, input: SessionUpdateInput, unit: WeightUnit = 'kg') =>
    apiClient.patch(
      `/api/v1/sessions/${id}?weight_unit=${unit}`,
      sessionUpdateSchema.parse(input),
      {
        schema: completedSessionSchema,
      },
    ),

  routines: (offset: number, signal?: AbortSignal, name = '') => {
    const trimmedName = name.trim();
    const nameParam = trimmedName ? `&name=${encodeURIComponent(trimmedName)}` : '';
    return apiClient.get(`/api/v1/routines?limit=20&offset=${offset}${nameParam}`, {
      schema: routinePageSchema,
      signal,
    });
  },
  routine: (id: number, signal?: AbortSignal, unit: WeightUnit = 'kg') =>
    apiClient.get(`/api/v1/routines/${id}?weight_unit=${unit}`, { schema: routineSchema, signal }),
  exercises: (
    bodyParts: string[],
    offset: number,
    signal?: AbortSignal,
    name = '',
    activityType = '',
    bookmarked?: boolean,
    origin?: 'catalogue' | 'custom',
    exactNames: readonly string[] = [],
  ) => {
    const bodyPartParams = [...new Set(bodyParts.map((part) => part.trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b))
      .map((part) => queryParameter('body_part', part))
      .join('');
    const trimmedName = name.trim();
    const nameParam = trimmedName ? queryParameter('name', trimmedName) : '';
    const bookmarkedParam =
      bookmarked === undefined ? '' : queryParameter('bookmarked', String(bookmarked));
    const originParam = origin ? queryParameter('origin', origin) : '';
    const exactNameParams = exactNames.map((value) => queryParameter('exact_name', value)).join('');
    return apiClient.get(
      `/api/v1/exercises?limit=20&offset=${offset}${bodyPartParams}${nameParam}${activityType ? queryParameter('activity_type', activityType) : ''}${bookmarkedParam}${originParam}${exactNameParams}`,
      { schema: exercisePageSchema, signal },
    );
  },
  createExercise: (form: FormData) =>
    apiClient.postMultipart('/api/v1/exercises', form, { schema: exerciseSchema }),
  updateExercise: (id: number, form: FormData) =>
    apiClient.patchMultipart(`/api/v1/exercises/${id}`, form, { schema: exerciseSchema }),
  deleteExercise: (id: number) => apiClient.delete(`/api/v1/exercises/${id}`),
  bookmarkExercise: (id: number) =>
    apiClient.put(`/api/v1/exercises/${id}/bookmark`, undefined, {
      schema: exerciseBookmarkSchema,
    }),
  unbookmarkExercise: (id: number) =>
    apiClient.delete(`/api/v1/exercises/${id}/bookmark`, {
      schema: exerciseBookmarkSchema,
    }),
  bodyParts: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/exercises/body-parts', {
      schema: bodyPartsSchema,
      signal,
    }),
  exerciseEvolution: (
    id: number,
    weight: WeightUnit,
    distance: 'km' | 'mi',
    signal?: AbortSignal,
  ) =>
    apiClient.get(
      `/api/v1/exercises/${id}/evolution?weight_unit=${weight}&distance_unit=${distance}`,
      {
        schema: exerciseEvolutionSchema,
        signal,
      },
    ),
  exerciseHistory: (id: number, offset: number, signal?: AbortSignal, unit: WeightUnit = 'kg') =>
    apiClient.get(`/api/v1/exercises/${id}/history?limit=20&offset=${offset}&weight_unit=${unit}`, {
      schema: exerciseHistoryPageSchema,
      signal,
    }),
  lastConfiguration: (id: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/exercises/${id}/last-configuration?weight_unit=kg`, {
      schema: exerciseConfigurationSchema,
      signal,
    }),
  exercise: (id: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/exercises/${id}`, {
      schema: exerciseSchema,
      signal,
    }),
  create: (form: FormData) =>
    apiClient.postMultipart('/api/v1/routines', form, { schema: routineSchema }),
  save: (input: RoutineInput, id: number) =>
    apiClient.patch(`/api/v1/routines/${id}`, routineInputSchema.parse(input), {
      schema: routineSchema,
    }),
};

function queryParameter(name: string, value: string) {
  return `&${name}=${encodeURIComponent(value)}`;
}
