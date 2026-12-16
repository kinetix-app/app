import { apiClient } from '@/services/apiClient';
import { createNativeFormDataFile } from '@/services/imagePicker';
import {
  collaboratorWorkoutsSchema,
  commentInputSchema,
  commentPageSchema,
  commentSchema,
  leagueResultOptionsSchema,
  likeSchema,
  mediaPathSchema,
  postPageSchema,
  postSchema,
  workoutDetailSchema,
  workoutOptionsSchema,
  workoutTemplateSchema,
  type LeaguePostType,
  type PostVisibility,
} from './schemas';

/** A picked photo: a web File, or a native file URI that fetch uploads itself. */
export type PostPhoto = Readonly<{
  uri: string;
  name: string;
  type: string;
  file?: Blob;
}>;

export type PostInput = Readonly<{
  /** A post without a workout or league result needs a caption, description or photo. */
  trainingSessionId: number | null;
  leagueId?: number | null;
  leagueResultId?: number | null;
  postType?: LeaguePostType | null;
  caption: string;
  description: string;
  visibility: PostVisibility;
  photos: readonly PostPhoto[];
  /** Shows on the post that the workout was done in this Jam, with its partners. */
  jamId?: number | null;
}>;

export function buildPostForm(input: PostInput) {
  const form = new FormData();
  if (input.trainingSessionId !== null)
    form.append('training_session_id', String(input.trainingSessionId));
  if (input.leagueId != null) form.append('league_id', String(input.leagueId));
  if (input.leagueResultId != null) form.append('league_result_id', String(input.leagueResultId));
  if (input.postType != null) form.append('post_type', input.postType);
  form.append('caption', input.caption.trim());
  form.append('description', input.description.trim());
  form.append('visibility', input.visibility);
  if (input.jamId) form.append('jam_id', String(input.jamId));
  for (const photo of input.photos) {
    if (photo.file) form.append('files', photo.file, photo.name);
    else
      form.append(
        'files',
        createNativeFormDataFile(photo.uri, photo.name, photo.type) as unknown as Blob,
      );
  }
  return form;
}

/** New text for a published post; the workout and photos stay as posted. */
export type PostEdit = Readonly<{ caption: string; description: string }>;

/** Optional cursor query parameter, e.g. "&before_id=42"; empty when there is none. */
function cursor(name: string, value: number | null) {
  return value ? `&${name}=${value}` : '';
}

export const feedApi = {
  posts: (
    beforeId: number | null,
    signal?: AbortSignal,
    scope: 'everyone' | 'friends' = 'friends',
  ) =>
    apiClient.get(`/api/v1/posts?limit=10&scope=${scope}` + cursor('before_id', beforeId), {
      schema: postPageSchema,
      signal,
    }),
  post: (postId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/posts/${postId}`, { schema: postSchema, signal }),
  create: (input: PostInput, signal?: AbortSignal) =>
    apiClient.postMultipart('/api/v1/posts', buildPostForm(input), { schema: postSchema, signal }),
  workout: (postId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/posts/${postId}/workout`, { schema: workoutDetailSchema, signal }),
  collaboratorWorkouts: (postId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/posts/${postId}/collaborator-workouts`, {
      schema: collaboratorWorkoutsSchema,
      signal,
    }),
  workoutOptions: (selectedSessionId: number | null, signal?: AbortSignal) =>
    apiClient.get(
      '/api/v1/posts/workout-options' +
        (selectedSessionId === null ? '' : `?selected_session_id=${selectedSessionId}`),
      { schema: workoutOptionsSchema, signal },
    ),
  leagueResultOptions: (selectedResultId: number | null, signal?: AbortSignal) =>
    apiClient.get(
      '/api/v1/posts/league-result-options' +
        (selectedResultId === null ? '' : `?selected_result_id=${selectedResultId}`),
      { schema: leagueResultOptionsSchema, signal },
    ),
  workoutTemplate: (postId: number) =>
    apiClient.get(`/api/v1/posts/${postId}/workout-template`, { schema: workoutTemplateSchema }),
  update: (postId: number, edit: PostEdit) =>
    apiClient.patch(
      `/api/v1/posts/${postId}`,
      { caption: edit.caption.trim(), description: edit.description.trim() },
      { schema: postSchema },
    ),
  saveTemplateExercises: (postId: number) =>
    apiClient.post(`/api/v1/posts/${postId}/workout-template/save-exercises`, undefined, {
      schema: workoutTemplateSchema,
    }),
  remove: (postId: number) => apiClient.delete(`/api/v1/posts/${postId}`),
  like: (postId: number, liked: boolean) =>
    liked
      ? apiClient.put(`/api/v1/posts/${postId}/like`, undefined, { schema: likeSchema })
      : apiClient.delete(`/api/v1/posts/${postId}/like`, { schema: likeSchema }),
  comments: (postId: number, afterId: number | null, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/posts/${postId}/comments?limit=30` + cursor('after_id', afterId), {
      schema: commentPageSchema,
      signal,
    }),
  addComment: (postId: number, comment: string) =>
    apiClient.post(`/api/v1/posts/${postId}/comments`, commentInputSchema.parse({ comment }), {
      schema: commentSchema,
    }),
  removeComment: (postId: number, commentId: number) =>
    apiClient.delete(`/api/v1/posts/${postId}/comments/${commentId}`),
  media: (path: string, signal?: AbortSignal) =>
    apiClient.getBlob(mediaPathSchema.parse(path), { signal }),
};
