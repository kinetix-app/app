import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageProvider } from '@/i18n/Language';
import { getObjective } from '../api';
import { ProfileScreen } from '../components/ProfileScreen';
import { completeAccount } from './fixtures';
import {
  useOptionalPushNotifications,
  type PushNotificationsController,
} from '@/features/notifications';

jest.mock('../api', () => ({
  getObjective: jest.fn(),
}));

jest.mock('@/features/notifications', () => ({
  useOptionalPushNotifications: jest.fn(),
}));

function renderProfile(push: PushNotificationsController | null) {
  jest.mocked(useOptionalPushNotifications).mockReturnValue(push);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider language="en">
        <ProfileScreen
          account={completeAccount}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          backLabel="Back"
          onSignOut={jest.fn()}
          signingOut={false}
          signOutError=""
        />
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getObjective).mockResolvedValue({ objective: 'build_muscle' });
});

test('shows push notification status states and test action on ProfileScreen', () => {
  const openPrompt = jest.fn();
  const sendTestNotification = jest.fn().mockResolvedValue(null);

  const makeClient = () =>
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
  const clients: QueryClient[] = [];
  const nextClient = () => {
    const c = makeClient();
    clients.push(c);
    return c;
  };
  const view = renderProfile({
    supported: true,
    permission: 'denied',
    registered: false,
    firebaseConfigured: true,
    pending: false,
    testFeedback: '',
    openPrompt,
    sendTestNotification,
    unregisterForSignOut: jest.fn(),
  });
  expect(screen.getByText('Off · tap to enable')).toBeTruthy();
  fireEvent.press(screen.getByText('Notifications'));
  expect(openPrompt).toHaveBeenCalledTimes(1);

  // Granted but pending Firebase setup
  jest.mocked(useOptionalPushNotifications).mockReturnValue({
    supported: true,
    permission: 'granted',
    registered: false,
    firebaseConfigured: false,
    pending: false,
    testFeedback: '',
    openPrompt,
    sendTestNotification,
    unregisterForSignOut: jest.fn(),
  });
  view.rerender(
    <QueryClientProvider client={nextClient()}>
      <LanguageProvider language="en">
        <ProfileScreen
          account={completeAccount}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          backLabel="Back"
          onSignOut={jest.fn()}
          signingOut={false}
          signOutError=""
        />
      </LanguageProvider>
    </QueryClientProvider>,
  );
  expect(screen.getByText('Permission granted · Firebase setup pending')).toBeTruthy();

  // Blocked in OS settings
  jest.mocked(useOptionalPushNotifications).mockReturnValue({
    supported: true,
    permission: 'blocked',
    registered: false,
    firebaseConfigured: true,
    pending: false,
    testFeedback: '',
    openPrompt,
    sendTestNotification,
    unregisterForSignOut: jest.fn(),
  });
  view.rerender(
    <QueryClientProvider client={nextClient()}>
      <LanguageProvider language="en">
        <ProfileScreen
          account={completeAccount}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          backLabel="Back"
          onSignOut={jest.fn()}
          signingOut={false}
          signOutError=""
        />
      </LanguageProvider>
    </QueryClientProvider>,
  );
  expect(screen.getByText('Turned off in Android settings · tap to open')).toBeTruthy();

  // Registered: shows Send test notification row and triggers action
  jest.mocked(useOptionalPushNotifications).mockReturnValue({
    supported: true,
    permission: 'granted',
    registered: true,
    firebaseConfigured: true,
    pending: false,
    testFeedback: 'Test notification sent to this device.',
    openPrompt,
    sendTestNotification,
    unregisterForSignOut: jest.fn(),
  });
  view.rerender(
    <QueryClientProvider client={nextClient()}>
      <LanguageProvider language="en">
        <ProfileScreen
          account={completeAccount}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          backLabel="Back"
          onSignOut={jest.fn()}
          signingOut={false}
          signOutError=""
        />
      </LanguageProvider>
    </QueryClientProvider>,
  );
  expect(screen.getByText('Enabled on this device')).toBeTruthy();
  fireEvent.press(screen.getByText('Send test notification'));
  expect(sendTestNotification).toHaveBeenCalledTimes(1);
  view.unmount();
  clients.forEach((c) => c.clear());
});

test('hides Send test notification when auth mode is clerk', () => {
  const previous = process.env.EXPO_PUBLIC_AUTH_MODE;
  process.env.EXPO_PUBLIC_AUTH_MODE = 'clerk';
  try {
    renderProfile({
      supported: true,
      permission: 'granted',
      registered: true,
      firebaseConfigured: true,
      pending: false,
      testFeedback: '',
      openPrompt: jest.fn(),
      sendTestNotification: jest.fn(),
      unregisterForSignOut: jest.fn(),
    });
    expect(screen.getByText('Enabled on this device')).toBeTruthy();
    expect(screen.queryByText('Send test notification')).toBeNull();
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_AUTH_MODE;
    else process.env.EXPO_PUBLIC_AUTH_MODE = previous;
  }
});
