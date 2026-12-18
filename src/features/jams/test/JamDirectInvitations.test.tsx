import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { LanguageProvider } from '@/i18n/Language';
import { apiClient, ApiError } from '@/services/apiClient';
import {
  IncomingJamInvitations,
  InviteFriendsToJam,
  JamDirectInvitationDetail,
} from '../components/JamDirectInvitations';
import { jamsApi } from '../api';
import { clearOpenJam, pendingOpenJam, rememberOpenJam } from '../pendingLink';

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
  id: 20,
  jam_id: 7,
  title: 'Push Day',
  creator: alice,
  participant_count: 1,
  expires_at: '2026-12-17T12:00:00Z',
  is_open: true,
  already_joined: false,
  status: 'pending' as const,
  created_at: '2026-12-16T12:00:00Z',
};

const sampleJam = {
  id: 7,
  title: 'Push Day',
  creator: alice,
  created_at: '2026-12-16T12:00:00Z',
  expires_at: '2026-12-17T12:00:00Z',
  ended_at: null,
  ended_by: null,
  end_reason: null,
  is_open: true,
  is_creator: false,
  participant_count: 2,
  participants: [
    { person: alice, joined_at: '2026-12-16T12:00:00Z', finished: false },
    { person: bob, joined_at: '2026-12-16T12:05:00Z', finished: false },
  ],
  my_session_id: null,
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
  clearOpenJam();
  jest.restoreAllMocks();
});

test('jamsApi and pendingOpenJam work as expected', async () => {
  rememberOpenJam(7);
  rememberOpenJam(7);
  expect(pendingOpenJam()).toBe(7);
  clearOpenJam();
  clearOpenJam();
  expect(pendingOpenJam()).toBeNull();

  const get = jest.spyOn(apiClient, 'get').mockResolvedValue([] as never);
  const post = jest.spyOn(apiClient, 'post').mockResolvedValue(sampleInvitation as never);

  await jamsApi.invitableFriends(7);
  expect(get).toHaveBeenCalledWith(
    '/api/v1/jams/7/invitable-friends',
    expect.objectContaining({ schema: expect.anything() }),
  );

  await jamsApi.incomingDirectInvitations();
  expect(get).toHaveBeenCalledWith(
    '/api/v1/me/jam-invitations',
    expect.objectContaining({ schema: expect.anything() }),
  );

  await jamsApi.directInvitationDetail(20);
  expect(get).toHaveBeenCalledWith(
    '/api/v1/me/jam-invitations/20',
    expect.objectContaining({ schema: expect.anything() }),
  );

  await jamsApi.inviteFriend(7, 2);
  expect(post).toHaveBeenCalledWith(
    '/api/v1/jams/7/direct-invitations',
    { user_id: 2 },
    expect.objectContaining({ schema: expect.anything() }),
  );

  await jamsApi.acceptDirectInvitation(20);
  expect(post).toHaveBeenCalledWith(
    '/api/v1/me/jam-invitations/20/accept',
    undefined,
    expect.objectContaining({ schema: expect.anything() }),
  );

  await jamsApi.declineDirectInvitation(20);
  expect(post).toHaveBeenCalledWith('/api/v1/me/jam-invitations/20/decline');
});

test('InviteFriendsToJam lists existing friends, handles errors, and sends invitations', async () => {
  jest
    .spyOn(jamsApi, 'invitableFriends')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue([
      { user: bob, pending_invitation: false },
      { user: carol, pending_invitation: true },
    ]);
  jest
    .spyOn(jamsApi, 'inviteFriend')
    .mockRejectedValueOnce(new ApiError(410, 'Ended'))
    .mockResolvedValue(sampleInvitation);

  renderWithProviders(<InviteFriendsToJam accountId={1} jamId={7} />);
  fireEvent.press(screen.getByText('Choose friends'));

  expect(await screen.findByText('Could not load friends. Try again.')).toBeTruthy();
  fireEvent.press(screen.getByText('Retry'));

  expect(await screen.findByText('Bob')).toBeTruthy();
  expect(screen.getByText('Carol')).toBeTruthy();
  expect(screen.getByText('Invited')).toBeTruthy();

  fireEvent.press(screen.getByText('Invite'));
  expect(await screen.findByText('This Jam has ended.')).toBeTruthy();

  fireEvent.press(screen.getByText('Invite'));
  await waitFor(() => expect(jamsApi.inviteFriend).toHaveBeenCalledWith(7, 2));
});

test('IncomingJamInvitations accepts and declines pending Jam invitations', async () => {
  jest.spyOn(jamsApi, 'incomingDirectInvitations').mockResolvedValue([sampleInvitation]);
  jest.spyOn(jamsApi, 'acceptDirectInvitation').mockResolvedValue(sampleJam);
  jest.spyOn(jamsApi, 'declineDirectInvitation').mockResolvedValue(undefined as never);

  const onJoined = jest.fn();
  renderWithProviders(<IncomingJamInvitations accountId={2} onJoined={onJoined} />);

  expect(await screen.findByText('Push Day')).toBeTruthy();
  expect(screen.getByText('Alice invited you')).toBeTruthy();

  fireEvent.press(screen.getByText('Join Jam'));
  await waitFor(() => expect(onJoined).toHaveBeenCalledWith(7));

  fireEvent.press(screen.getByText('Decline'));
  await waitFor(() => expect(jamsApi.declineDirectInvitation).toHaveBeenCalledWith(20));
});

test('JamDirectInvitationDetail handles 404, ended Jam, accept, decline, and already joined', async () => {
  jest.spyOn(jamsApi, 'directInvitationDetail').mockImplementation(async (id) => {
    if (id === 99) throw new ApiError(404, 'Not found');
    if (id === 21) return { ...sampleInvitation, id: 21, is_open: false };
    if (id === 22) return { ...sampleInvitation, id: 22, already_joined: true };
    return { ...sampleInvitation, id };
  });
  jest.spyOn(jamsApi, 'acceptDirectInvitation').mockResolvedValue(sampleJam);
  jest.spyOn(jamsApi, 'declineDirectInvitation').mockResolvedValue(undefined as never);

  const onBack = jest.fn();
  const onJoined = jest.fn();

  const missingView = renderWithProviders(
    <JamDirectInvitationDetail accountId={2} id={99} onBack={onBack} />,
  );
  expect(await screen.findByText('This invitation is no longer available.')).toBeTruthy();
  missingView.unmount();

  const closedView = renderWithProviders(
    <JamDirectInvitationDetail accountId={2} id={21} onBack={onBack} />,
  );
  expect(await screen.findByText('This Jam has ended.')).toBeTruthy();
  closedView.unmount();

  const declineView = renderWithProviders(
    <JamDirectInvitationDetail accountId={2} id={20} onBack={onBack} />,
  );
  fireEvent.press(await screen.findByText('Decline'));
  await waitFor(() => expect(onBack).toHaveBeenCalled());
  declineView.unmount();

  const openView = renderWithProviders(
    <JamDirectInvitationDetail accountId={2} id={23} onBack={onBack} onJoined={onJoined} />,
  );
  fireEvent.press(await screen.findByText('Join Jam'));
  await waitFor(() => expect(onJoined).toHaveBeenCalledWith(7));
  openView.unmount();

  renderWithProviders(
    <JamDirectInvitationDetail accountId={2} id={22} onBack={onBack} onJoined={onJoined} />,
  );
  fireEvent.press(await screen.findByText('Open Jam'));
  expect(onJoined).toHaveBeenCalledTimes(2);
});
