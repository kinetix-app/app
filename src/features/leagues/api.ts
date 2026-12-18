import { apiClient } from '@/services/apiClient';
import {
  createdLeagueSchema,
  notifiedLeagueResultSchema,
  directLeagueInvitationListSchema,
  directLeagueInvitationSchema,
  invitationSchema,
  leagueDetailSchema,
  leagueInvitableFriendListSchema,
  leaguePicturePathSchema,
  memberPicturePathSchema,
  leagueListSchema,
  timezonesSchema,
  previewSchema,
  leagueRoundResultsSchema,
  pendingResultsSchema,
  roundsSchema,
  contributionsPageSchema,
  standingsPageSchema,
  scoreHistoryPageSchema,
  type ScoringFormula,
} from './schemas';

export const leagueDirectInvitationsKey = (accountId: number) =>
  ['leagues', accountId, 'direct-invitations'] as const;

export const leagueInvitableFriendsKey = (accountId: number, leagueId: number) =>
  ['leagues', accountId, leagueId, 'invitable-friends'] as const;
type StandingsScope = number | ScoringFormula | null;
export type LeagueScoreCursor = Readonly<{ localDay: string; sessionId?: number | null }>;

function standingsQuery(scope: StandingsScope, offset: number) {
  const query = `offset=${offset}`;
  if (typeof scope === 'number') return `${query}&round_id=${scope}`;
  if (scope) return `${query}&scoring_formula=${scope}`;
  return query;
}

// Keep recently viewed league data available during in-app navigation.
export const leagueViewGcTime = 60_000;

export const leaguesApi = {
  notifiedResult: (resultId: number, penalty: boolean, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/results/by-id/${resultId}?penalty=${penalty}`, {
      schema: notifiedLeagueResultSchema,
      signal,
    }),
  list: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/leagues', { schema: leagueListSchema, signal }),
  detail: (id: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/${id}`, { schema: leagueDetailSchema, signal }),
  picture: (path: string, signal?: AbortSignal) => {
    const result = leaguePicturePathSchema.or(memberPicturePathSchema).parse(path);
    return apiClient.getBlob(result, { signal });
  },
  rounds: (id: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/${id}/standings/rounds`, { schema: roundsSchema, signal }),
  standingsPage: (id: number, scope: StandingsScope, offset: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/${id}/standings/page?${standingsQuery(scope, offset)}`, {
      schema: standingsPageSchema,
      signal,
    }),
  contributions: (id: number, scope: StandingsScope, offset: number, signal?: AbortSignal) =>
    apiClient.get(
      `/api/v1/leagues/${id}/standings/contributions?${standingsQuery(scope, offset)}`,
      {
        schema: contributionsPageSchema,
        signal,
      },
    ),
  changeRole: (leagueId: number, memberId: number, role: 'admin' | 'member') =>
    apiClient.patch(
      `/api/v1/leagues/${leagueId}/members/${memberId}/role`,
      { role },
      { schema: leagueDetailSchema },
    ),
  scoreHistory: (
    leagueId: number,
    memberId: number,
    before: LeagueScoreCursor | null,
    signal?: AbortSignal,
  ) => {
    const query = before
      ? `?before=${before.localDay}${before.sessionId ? `&before_session_id=${before.sessionId}` : ''}`
      : '';
    return apiClient.get(`/api/v1/leagues/${leagueId}/members/${memberId}/score-history${query}`, {
      schema: scoreHistoryPageSchema,
      signal,
    });
  },
  savedResults: (id: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/${id}/results`, {
      schema: leagueRoundResultsSchema,
      signal,
    }),
  pendingResults: (id: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/${id}/results/pending`, {
      schema: pendingResultsSchema,
      signal,
    }),
  acknowledge: (leagueId: number, resultId: number) =>
    apiClient.post(`/api/v1/leagues/${leagueId}/results/${resultId}/acknowledge`),
  timezones: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/leagues/timezones', { schema: timezonesSchema, signal }),
  createConfiguration: (form: FormData) =>
    apiClient.postMultipart('/api/v1/leagues/configuration', form, { schema: createdLeagueSchema }),
  saveConfiguration: (id: number, form: FormData) =>
    apiClient.postMultipart(`/api/v1/leagues/${id}/configuration`, form, {
      schema: leagueDetailSchema,
    }),
  deleteLeague: (id: number) => apiClient.delete(`/api/v1/leagues/${id}`),
  leaveLeague: (id: number) => apiClient.delete(`/api/v1/leagues/${id}/members/me`),
  invite: (id: number) =>
    apiClient.post(`/api/v1/leagues/${id}/invitations`, undefined, { schema: invitationSchema }),
  invitationPicture: (token: string, signal?: AbortSignal) =>
    apiClient.getBlob(`/api/v1/league-invitations/${encodeURIComponent(token)}/picture`, {
      signal,
    }),
  preview: (token: string, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/league-invitations/${encodeURIComponent(token)}`, {
      schema: previewSchema,
      signal,
    }),
  accept: (token: string) =>
    apiClient.post(`/api/v1/league-invitations/${encodeURIComponent(token)}/accept`, undefined, {
      schema: leagueDetailSchema,
    }),
  invitableFriends: (leagueId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/leagues/${leagueId}/invitable-friends`, {
      schema: leagueInvitableFriendListSchema,
      signal,
    }),
  inviteFriend: (leagueId: number, userId: number) =>
    apiClient.post(
      `/api/v1/leagues/${leagueId}/direct-invitations`,
      { user_id: userId },
      { schema: directLeagueInvitationSchema },
    ),
  incomingDirectInvitations: (signal?: AbortSignal) =>
    apiClient.get('/api/v1/me/league-invitations', {
      schema: directLeagueInvitationListSchema,
      signal,
    }),
  directInvitationDetail: (invitationId: number, signal?: AbortSignal) =>
    apiClient.get(`/api/v1/me/league-invitations/${invitationId}`, {
      schema: directLeagueInvitationSchema,
      signal,
    }),
  acceptDirectInvitation: (invitationId: number) =>
    apiClient.post(`/api/v1/me/league-invitations/${invitationId}/accept`, undefined, {
      schema: leagueDetailSchema,
    }),
  declineDirectInvitation: (invitationId: number) =>
    apiClient.post(`/api/v1/me/league-invitations/${invitationId}/decline`),
};
