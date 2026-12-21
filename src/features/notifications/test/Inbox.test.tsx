import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageProvider, type Language } from '@/i18n/Language';
import { subscribePushNotifications } from '@/services/notifications/pushNotifications';
import { inboxApi } from '../api';
import { NotificationInbox } from '../Inbox';
import type { Notification } from '../schemas';

jest.mock('@/services/notifications/pushNotifications', () => ({
  subscribePushNotifications: jest.fn(() => () => {}),
}));
jest.mock('../api', () => ({
  inboxApi: {
    list: jest.fn(),
    count: jest.fn(),
    read: jest.fn(),
  },
}));

jest.mock('@/features/friends', () => ({
  PersonScreen: ({ personId, onBack }: { personId: number; onBack: () => void }) => {
    const { Text, Pressable } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onBack}>
        <Text>{`Person:${personId}`}</Text>
      </Pressable>
    );
  },
}));

jest.mock('@/features/feed/components/CommentsScreen', () => ({
  CommentsScreen: ({ postId, onBack }: { postId: number; onBack: () => void }) => {
    const { Text, Pressable } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onBack}>
        <Text>{`Comments:${postId}`}</Text>
      </Pressable>
    );
  },
}));

jest.mock('@/features/leagues', () => ({
  LeaguesScreen: ({ initialLeagueId }: { initialLeagueId?: number }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{`League:${initialLeagueId}`}</Text>;
  },
}));

jest.mock('@/features/leagues/components/DirectInvitations', () => ({
  DirectInvitationDetail: ({ id, onBack }: { id: number; onBack: () => void }) => {
    const { Text, Pressable } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onBack}>
        <Text>{`Invite:${id}`}</Text>
      </Pressable>
    );
  },
}));

jest.mock('@/features/leagues/components/LeagueNotificationResult', () => ({
  LeagueNotificationResult: ({
    resultId,
    penalty,
    onBack,
  }: {
    resultId: number;
    penalty: boolean;
    onBack: () => void;
  }) => {
    const { Text, Pressable } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onBack}>
        <Text>{`${penalty ? 'Penalty' : 'Result'}:${resultId}`}</Text>
      </Pressable>
    );
  },
}));

jest.mock('@/features/jams/components/JamDirectInvitations', () => ({
  JamDirectInvitationDetail: ({ id, onBack }: { id: number; onBack: () => void }) => {
    const { Text, Pressable } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onBack}>
        <Text>{`JamInvite:${id}`}</Text>
      </Pressable>
    );
  },
}));

jest.mock('@/features/jams/components/JamScreen', () => ({
  JamScreen: ({ jamId, onBack }: { jamId: number; onBack: () => void }) => {
    const { Text, Pressable } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onBack}>
        <Text>{`JamSummary:${jamId}`}</Text>
      </Pressable>
    );
  },
}));

function renderInbox(language: Language = 'en') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language={language}>
        <NotificationInbox accountId={7} />
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  jest.spyOn(Linking, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
  jest.mocked(inboxApi.count).mockResolvedValue(0);
  jest.mocked(inboxApi.list).mockResolvedValue([]);
  jest.mocked(inboxApi.read).mockResolvedValue(undefined as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('shows unread badge capped at 99+, empty state, and error retry', async () => {
  jest.mocked(inboxApi.count).mockResolvedValue(120);
  jest.mocked(inboxApi.list).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);

  renderInbox('en');

  expect(await screen.findByText('99+')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Notifications (120)'));

  expect(await screen.findByText('Could not load. Retry')).toBeTruthy();
  fireEvent.press(screen.getByText('Could not load. Retry'));

  expect(await screen.findByText('All caught up')).toBeTruthy();
  expect(screen.getByText('120 unread')).toBeTruthy();

  fireEvent.press(screen.getByText('Mark all as read'));
  await waitFor(() => expect(inboxApi.read).toHaveBeenCalledWith(null));
});

test('lists notifications, marks as read, navigates by kind, and handles read errors', async () => {
  const now = Date.now();
  const items: Notification[] = [
    {
      id: 1,
      actor_id: 11,
      actor_name: 'Alice',
      target_id: 11,
      kind: 'friend_request',
      created_at: new Date(now).toISOString(),
      read_at: null,
    },
    {
      id: 2,
      actor_id: 12,
      actor_name: 'Bob',
      target_id: 22,
      kind: 'post_comment',
      created_at: new Date(now - 5 * 60000).toISOString(),
      read_at: '2026-12-10T10:00:00Z',
    },
    {
      id: 3,
      actor_id: 13,
      actor_name: null,
      target_id: 33,
      kind: 'league_invitation',
      created_at: new Date(now - 2 * 3600000).toISOString(),
      read_at: null,
    },
    {
      id: 4,
      actor_id: 14,
      actor_name: 'Dana',
      target_id: 44,
      kind: 'league',
      created_at: new Date(now - 3 * 86400000).toISOString(),
      read_at: null,
    },
    {
      id: 5,
      actor_id: 15,
      actor_name: 'Eve',
      target_id: 55,
      kind: 'jam',
      created_at: new Date(now - 4 * 86400000).toISOString(),
      read_at: null,
    },
  ];
  jest.mocked(inboxApi.count).mockResolvedValue(4);
  jest.mocked(inboxApi.list).mockResolvedValue(items);

  renderInbox('en');
  fireEvent.press(await screen.findByLabelText('Notifications (4)'));

  expect(await screen.findByText(/sent you a friend request/)).toBeTruthy();
  expect(screen.getByText('5m ago')).toBeTruthy();
  expect(screen.getByText('2h ago')).toBeTruthy();

  // Open friend notification -> PersonScreen, then navigate back.
  fireEvent.press(screen.getByText(/sent you a friend request/));
  expect(await screen.findByText('Person:11')).toBeTruthy();
  fireEvent.press(screen.getByText('Person:11'));

  // Open post notification -> CommentsScreen, then navigate back.
  fireEvent.press(await screen.findByText(/commented on your post/));
  expect(await screen.findByText('Comments:22')).toBeTruthy();
  fireEvent.press(screen.getByText('Comments:22'));

  // Open league_invitation -> DirectInvitationDetail, then navigate back.
  fireEvent.press(await screen.findByText(/invited you to a league/));
  expect(await screen.findByText('Invite:33')).toBeTruthy();
  fireEvent.press(screen.getByText('Invite:33'));

  // Open league -> LeaguesScreen, then Back.
  fireEvent.press(await screen.findByText(/there is an update in your league/));
  expect(await screen.findByText('League:44')).toBeTruthy();
  fireEvent.press(screen.getByText('Back'));

  // Open jam -> shows unavailable fallback message.
  fireEvent.press(await screen.findByText(/there is an update in your Jam/));
  expect(await screen.findByText('This content is no longer available.')).toBeTruthy();

  // Read mutation failure shows alert.
  jest.mocked(inboxApi.read).mockRejectedValueOnce(new Error('fail'));
  fireEvent.press(screen.getByText(/sent you a friend request/));
  expect(await screen.findByText('Could not mark as read. Please try again.')).toBeTruthy();

  fireEvent.press(screen.getByLabelText('Back'));
});

test('opens deep link for recipient and supports Spanish labels', async () => {
  const listeners: { url?: (event: { url: string }) => void } = {};
  jest
    .spyOn(Linking, 'getInitialURL')
    .mockResolvedValue(
      'kinetix://notifications?friendActor=9&friendRecipient=7&notificationKind=post_like&notificationTarget=88',
    );
  jest.spyOn(Linking, 'addEventListener').mockImplementation((_event, cb) => {
    listeners.url = cb as (event: { url: string }) => void;
    return { remove: jest.fn() } as never;
  });

  renderInbox('es');

  expect(await screen.findByText('Comments:88')).toBeTruthy();
  fireEvent.press(screen.getByText('Comments:88'));
  expect(await screen.findByText('Notificaciones')).toBeTruthy();
  expect(screen.getByText('Estás al día')).toBeTruthy();

  // Unrelated / invalid deep links are ignored.
  listeners.url?.({ url: 'kinetix://notifications?friendActor=9&friendRecipient=999' });
  listeners.url?.({ url: 'not-a-valid-url' });
  expect(screen.queryByText('Person:9')).toBeNull();
});

test('refreshes unread count immediately when a push notification arrives', async () => {
  let pushListener: (() => void) | undefined;
  jest.mocked(subscribePushNotifications).mockImplementation((cb) => {
    pushListener = () => cb({ title: 'Kinetix', body: 'New comment', data: {} });
    return () => {};
  });
  jest.mocked(inboxApi.count).mockResolvedValueOnce(0).mockResolvedValueOnce(1);

  renderInbox('en');
  expect(await screen.findByLabelText('Notifications (0)')).toBeTruthy();

  act(() => {
    pushListener?.();
  });

  expect(await screen.findByLabelText('Notifications (1)')).toBeTruthy();
});

test('shows round results notifications and opens deep link for league results', async () => {
  jest
    .spyOn(Linking, 'getInitialURL')
    .mockResolvedValue(
      'kinetix://?friendActor=0&friendRecipient=7&notificationKind=league&notificationTarget=44',
    );
  jest.mocked(inboxApi.count).mockResolvedValue(1);
  jest.mocked(inboxApi.list).mockResolvedValue([
    {
      id: 9,
      actor_id: null,
      actor_name: null,
      target_id: 44,
      kind: 'league',
      created_at: new Date().toISOString(),
      read_at: null,
    },
  ]);

  renderInbox('en');
  expect(await screen.findByText('League:44')).toBeTruthy();
  fireEvent.press(screen.getByText('Back'));
  expect(await screen.findByText('Round results are ready')).toBeTruthy();
});

test.each([
  ['jam_invitation', 'JamInvite:31', 9],
  ['jam_ended', 'JamSummary:31', 9],
  ['league_round_result', 'Result:31', 0],
  ['league_penalty', 'Penalty:31', 0],
])('opens deep link for %s', async (kind, expectedText, actor) => {
  jest
    .spyOn(Linking, 'getInitialURL')
    .mockResolvedValue(
      `kinetix://?friendActor=${actor}&friendRecipient=7&notificationKind=${kind}&notificationTarget=31`,
    );
  renderInbox('en');
  expect(await screen.findByText(expectedText)).toBeTruthy();
});
