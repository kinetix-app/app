import * as Linking from 'expo-linking';
import { workoutTemplateSchema } from '@/features/feed/schemas';
import { apiClient } from '@/services/apiClient';
import {
  directJamInvitationListSchema,
  directJamInvitationSchema,
  jamCreatedSchema,
  jamDetailSchema,
  jamInvitableFriendListSchema,
  jamInvitationSchema,
  jamLinkSchema,
  jamListSchema,
  jamProgressSchema,
} from './schemas';

export const jamDirectInvitationsKey = (accountId: number) =>
  ['jams', accountId, 'direct-invitations'] as const;

export const jamInvitableFriendsKey = (accountId: number, jamId: number) =>
  ['jams', accountId, 'detail', jamId, 'invitable-friends'] as const;

export const jamsKey = (accountId: number) => ['jams', accountId] as const;
export const jamKey = (accountId: number, jamId: number) =>
  [...jamsKey(accountId), 'detail', jamId] as const;
export const jamProgressKey = (accountId: number, jamId: number) =>
  [...jamKey(accountId, jamId), 'progress'] as const;

/** The app link friends open to join; on the web it is this site's /jam/{token} page. */
export function jamLinkUrl(token: string) {
  return Linking.createURL(`jam/${encodeURIComponent(token)}`);
}

const invitation = (token: string) => `/api/v1/jam-invitations/${encodeURIComponent(token)}`;

export const jamsApi = {
  list: (signal?: AbortSignal) => apiClient.get('/api/v1/jams', { schema: jamListSchema, signal }),
  detail: (jamId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/jams/${jamId}`, { schema: jamDetailSchema, signal }),
  create: (routineId: number) =>
    apiClient.post('/api/v1/jams', { routine_id: routineId }, { schema: jamCreatedSchema }),
  progress: (jamId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/jams/${jamId}/progress`, { schema: jamProgressSchema, signal }),
  link: (jamId: number) =>
    apiClient.post(`/api/v1/jams/${jamId}/links`, undefined, { schema: jamLinkSchema }),
  end: (jamId: number) =>
    apiClient.post(`/api/v1/jams/${jamId}/end`, undefined, { schema: jamDetailSchema }),
  workout: (jamId: number) =>
    apiClient.get(`/api/v1/jams/${jamId}/workout`, { schema: workoutTemplateSchema }),
  preview: (token: string, signal?: AbortSignal) =>
    apiClient.get(invitation(token), { schema: jamInvitationSchema, signal }),
  join: (token: string) =>
    apiClient.post(`${invitation(token)}/join`, undefined, { schema: jamDetailSchema }),
  invitableFriends: (jamId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/jams/${jamId}/invitable-friends`, {
      schema: jamInvitableFriendListSchema,
      signal,
    }),
  inviteFriend: (jamId: number, userId: number) =>
    apiClient.post(
      `/api/v1/jams/${jamId}/direct-invitations`,
      { user_id: userId },
      { schema: directJamInvitationSchema },
    ),
  incomingDirectInvitations: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/me/jam-invitations', {
      schema: directJamInvitationListSchema,
      signal,
    }),
  directInvitationDetail: (invitationId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/me/jam-invitations/${invitationId}`, {
      schema: directJamInvitationSchema,
      signal,
    }),
  acceptDirectInvitation: (invitationId: number) =>
    apiClient.post(`/api/v1/me/jam-invitations/${invitationId}/accept`, undefined, {
      schema: jamDetailSchema,
    }),
  declineDirectInvitation: (invitationId: number) =>
    apiClient.post(`/api/v1/me/jam-invitations/${invitationId}/decline`),
};
