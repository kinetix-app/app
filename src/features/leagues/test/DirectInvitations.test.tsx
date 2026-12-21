import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { LanguageProvider } from '@/i18n/Language';
import { apiClient, ApiError } from '@/services/apiClient';
import { leaguesApi } from '../api';
import {
  DirectInvitationDetail,
  IncomingLeagueInvitations,
  InvitePerson,
} from '../components/DirectInvitations';
import { legacyScoringRules } from '../schemas';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));

jest.mock('@/features/friends', () => ({
  PersonAvatar: ({ person }: { person: { display_name: string | null } }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{`Avatar:${person.display_name}`}</Text>;
  },
}));

const alice = { id: 1, display_name: 'Alice', has_picture: false };
const bob = { id: 2, display_name: 'Bob', has_picture: false };
const carol = { id: 3, display_name: 'Carol', has_picture: false };

const sampleInvitation = {
  id: 10,
  league_id: 9,
  league_name: 'Iron League',
  description: 'Weekly strength challenge',
  member_count: 3,
  inviter: alice,
  recipient_id: 2,
  status: 'pending' as const,
  already_member: false,
  created_at: '2026-12-16T12:00:00Z',
};

const sampleLeague = {
  id: 9,
  name: 'Iron League',
  description: 'Weekly strength challenge',
  timezone: 'Europe/Madrid',
  role: 'member' as const,
  picture_url: null,
  created_at: '2026-12-16T10:00:00Z',
  round_frequency: 'weekly' as const,
  scoring_rules: legacyScoringRules,
  creator_id: 1,
  members: [
    {
      user_id: 2,
      display_name: 'Bob',
      role: 'member' as const,
      joined_at: null,
      picture_url: null,
    },
  ],
};

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language="en">{ui}</LanguageProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  jest.restoreAllMocks();
});

test('leaguesApi direct friend invitation methods call the expected endpoints', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue([] as never);
  const post = jest.spyOn(apiClient, 'post').mockResolvedValue(sampleInvitation as never);

  await leaguesApi.invitableFriends(9);
  expect(get).toHaveBeenCalledWith(
    '/api/v1/leagues/9/invitable-friends',
    expect.objectContaining({ schema: expect.anything() }),
  );

  await leaguesApi.inviteFriend(9, 2);
  expect(post).toHaveBeenCalledWith(
    '/api/v1/leagues/9/direct-invitations',
    { user_id: 2 },
    expect.objectContaining({ schema: expect.anything() }),
  );

  await leaguesApi.incomingDirectInvitations();
  expect(get).toHaveBeenCalledWith(
    '/api/v1/me/league-invitations',
    expect.objectContaining({ schema: expect.anything() }),
  );

  await leaguesApi.directInvitationDetail(10);
  expect(get).toHaveBeenCalledWith(
    '/api/v1/me/league-invitations/10',
    expect.objectContaining({ schema: expect.anything() }),
  );

  await leaguesApi.acceptDirectInvitation(10);
  expect(post).toHaveBeenCalledWith(
    '/api/v1/me/league-invitations/10/accept',
    undefined,
    expect.objectContaining({ schema: expect.anything() }),
  );

  await leaguesApi.declineDirectInvitation(10);
  expect(post).toHaveBeenCalledWith('/api/v1/me/league-invitations/10/decline');
});

test('InvitePerson lists existing friends, handles errors, and sends invitations', async () => {
  jest
    .spyOn(leaguesApi, 'invitableFriends')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue([
      { user: bob, pending_invitation: false },
      { user: carol, pending_invitation: true },
    ]);
  jest
    .spyOn(leaguesApi, 'inviteFriend')
    .mockRejectedValueOnce(new Error('fail'))
    .mockResolvedValue(sampleInvitation);

  const { toJSON } = renderWithProviders(<InvitePerson accountId={1} />);
  expect(toJSON()).toBeNull();

  renderWithProviders(<InvitePerson accountId={1} leagueId={9} />);
  fireEvent.press(screen.getByLabelText('Invite friends'));

  expect(await screen.findByText('Could not load friends. Try again.')).toBeTruthy();
  fireEvent.press(screen.getByText('Retry'));

  expect(await screen.findByText('Bob')).toBeTruthy();
  expect(screen.getByText('Carol')).toBeTruthy();
  expect(screen.getByText('Invited')).toBeTruthy();

  fireEvent.press(screen.getByText('Invite'));
  expect(await screen.findByText('Could not send the invitation. Try again.')).toBeTruthy();

  fireEvent.press(screen.getByText('Invite'));
  await waitFor(() => expect(leaguesApi.inviteFriend).toHaveBeenCalledWith(9, 2));
});

test('IncomingLeagueInvitations accepts and declines pending invitations', async () => {
  jest.spyOn(leaguesApi, 'incomingDirectInvitations').mockResolvedValue([sampleInvitation]);
  jest.spyOn(leaguesApi, 'acceptDirectInvitation').mockResolvedValue(sampleLeague);
  jest.spyOn(leaguesApi, 'declineDirectInvitation').mockResolvedValue(undefined as never);

  const onJoined = jest.fn();
  renderWithProviders(<IncomingLeagueInvitations accountId={2} onJoined={onJoined} />);

  expect(await screen.findByText('Iron League')).toBeTruthy();
  expect(screen.getByText('Invited by Alice')).toBeTruthy();

  fireEvent.press(screen.getByText('Join league'));
  await waitFor(() => expect(onJoined).toHaveBeenCalledWith(9));

  fireEvent.press(screen.getByText('Decline'));
  await waitFor(() => expect(leaguesApi.declineDirectInvitation).toHaveBeenCalledWith(10));
});

test('DirectInvitationDetail handles 404, accept, decline, and already-accepted states', async () => {
  jest.spyOn(leaguesApi, 'directInvitationDetail').mockImplementation(async (id) => {
    if (id === 99) throw new ApiError(404, 'Not found');
    if (id === 11) return { ...sampleInvitation, id: 11, already_member: true };
    return { ...sampleInvitation, id };
  });
  jest.spyOn(leaguesApi, 'acceptDirectInvitation').mockResolvedValue(sampleLeague);
  jest.spyOn(leaguesApi, 'declineDirectInvitation').mockResolvedValue(undefined as never);

  const onBack = jest.fn();
  const onAccepted = jest.fn();

  const unavailable = renderWithProviders(
    <DirectInvitationDetail accountId={2} id={99} onBack={onBack} />,
  );
  expect(await screen.findByText('This invitation is no longer available.')).toBeTruthy();
  unavailable.unmount();

  const declineView = renderWithProviders(
    <DirectInvitationDetail accountId={2} id={10} onBack={onBack} />,
  );
  expect(await screen.findByText('Weekly strength challenge')).toBeTruthy();
  fireEvent.press(screen.getByText('Decline'));
  await waitFor(() => expect(onBack).toHaveBeenCalled());
  declineView.unmount();

  const acceptView = renderWithProviders(
    <DirectInvitationDetail accountId={2} id={12} onBack={onBack} onAccepted={onAccepted} />,
  );
  fireEvent.press(await screen.findByText('Join league'));
  await waitFor(() => expect(onAccepted).toHaveBeenCalledWith(9));
  acceptView.unmount();

  renderWithProviders(
    <DirectInvitationDetail accountId={2} id={11} onBack={onBack} onAccepted={onAccepted} />,
  );
  fireEvent.press(await screen.findByText('Open league'));
  expect(onAccepted).toHaveBeenCalledTimes(2);
});
