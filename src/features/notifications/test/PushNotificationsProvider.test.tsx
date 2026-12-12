import React from 'react';
import { Text, View } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Button } from '@/components/Button';
import { LanguageProvider } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import {
  deleteLocalDevicePushToken,
  ensurePushDefaultChannel,
  fetchDevicePushToken,
  getPushPermissionState,
  isAndroidPushSupported,
  isPushFirebaseConfigured,
  openPushNotificationSettings,
  requestPushPermission,
  subscribePushTokenChanges,
} from '@/services/notifications/pushNotifications';
import { pushDevicesApi } from '../api';
import {
  PushNotificationsProvider,
  usePushNotifications,
} from '../components/PushNotificationsProvider';
import { pushDeviceStorage } from '../pushDeviceStorage';

jest.mock('@/services/notifications/pushNotifications', () => ({
  isAndroidPushSupported: jest.fn(),
  ensurePushDefaultChannel: jest.fn(),
  getPushPermissionState: jest.fn(),
  requestPushPermission: jest.fn(),
  openPushNotificationSettings: jest.fn(),
  isPushFirebaseConfigured: jest.fn(),
  fetchDevicePushToken: jest.fn(),
  deleteLocalDevicePushToken: jest.fn(),
  subscribePushTokenChanges: jest.fn(),
}));
jest.mock('../api', () => ({
  pushDevicesApi: {
    list: jest.fn(),
    register: jest.fn(),
    unregister: jest.fn(),
    sendTest: jest.fn(),
  },
}));
jest.mock('../pushDeviceStorage', () => ({
  pushDeviceStorage: {
    getOrCreateInstallationId: jest.fn(),
    getPromptDecision: jest.fn(),
    setPromptDecision: jest.fn(),
    getRegistration: jest.fn(),
    saveRegistration: jest.fn(),
    clearRegistration: jest.fn(),
  },
}));

let tokenChangedListener: ((token: string) => void) | null = null;

function Harness({ onSignOutResult }: { onSignOutResult?: (ok: boolean) => void }) {
  const push = usePushNotifications();
  return (
    <View>
      <Text testID="status">{`${push.permission}:${push.registered ? 'registered' : 'unregistered'}`}</Text>
      <Text testID="feedback">{push.testFeedback}</Text>
      <Button title="Open Prompt" onPress={push.openPrompt} />
      <Button title="Send Test" onPress={() => void push.sendTestNotification()} />
      <Button
        title="Sign Out"
        onPress={() => {
          void push.unregisterForSignOut().then((ok) => onSignOutResult?.(ok));
        }}
      />
    </View>
  );
}

function mount(onSignOutResult?: (ok: boolean) => void) {
  return render(
    <LanguageProvider language="en">
      <PushNotificationsProvider accountId={42}>
        <Harness onSignOutResult={onSignOutResult} />
      </PushNotificationsProvider>
    </LanguageProvider>,
  );
}

beforeEach(() => {
  tokenChangedListener = null;
  jest.resetAllMocks();
  jest.mocked(isAndroidPushSupported).mockReturnValue(true);
  jest.mocked(ensurePushDefaultChannel).mockResolvedValue();
  jest.mocked(getPushPermissionState).mockResolvedValue('denied');
  jest.mocked(requestPushPermission).mockResolvedValue('granted');
  jest.mocked(openPushNotificationSettings).mockResolvedValue();
  jest.mocked(isPushFirebaseConfigured).mockResolvedValue(true);
  jest.mocked(fetchDevicePushToken).mockResolvedValue('fcm_initial_device_token_12345');
  jest.mocked(deleteLocalDevicePushToken).mockResolvedValue();
  jest.mocked(subscribePushTokenChanges).mockImplementation((cb) => {
    tokenChangedListener = cb;
    return () => {
      tokenChangedListener = null;
    };
  });
  jest
    .mocked(pushDeviceStorage.getOrCreateInstallationId)
    .mockResolvedValue('3e17c183-38a9-4b5c-b953-000000000777');
  jest.mocked(pushDeviceStorage.getPromptDecision).mockResolvedValue(null);
  jest.mocked(pushDeviceStorage.setPromptDecision).mockResolvedValue();
  jest.mocked(pushDeviceStorage.getRegistration).mockResolvedValue(null);
  jest.mocked(pushDeviceStorage.saveRegistration).mockResolvedValue();
  jest.mocked(pushDeviceStorage.clearRegistration).mockResolvedValue();
  jest.mocked(pushDevicesApi.register).mockResolvedValue({
    id: 1,
    installation_id: '3e17c183-38a9-4b5c-b953-000000000777',
    platform: 'android',
    provider: 'fcm',
    created_at: '2026-12-09T18:00:00Z',
    updated_at: '2026-12-09T18:00:00Z',
  });
  jest.mocked(pushDevicesApi.unregister).mockResolvedValue();
  jest.mocked(pushDevicesApi.sendTest).mockResolvedValue({
    attempted: 1,
    delivered: 1,
    invalid_removed: 0,
    failed: 0,
  });
});

test('explains permission first, registers token on approval, handles rotation, and unregisters on sign-out', async () => {
  const onSignOutResult = jest.fn();
  mount(onSignOutResult);

  expect(await screen.findByText('Stay updated with Kinetix')).toBeTruthy();
  expect(requestPushPermission).not.toHaveBeenCalled();

  fireEvent.press(screen.getByText('Enable notifications'));

  await waitFor(() =>
    expect(pushDevicesApi.register).toHaveBeenCalledWith('3e17c183-38a9-4b5c-b953-000000000777', {
      platform: 'android',
      provider: 'fcm',
      push_token: 'fcm_initial_device_token_12345',
    }),
  );
  await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('granted:registered'));

  // Token refresh updates the same installation ID on the backend.
  jest.mocked(getPushPermissionState).mockResolvedValue('granted');
  await act(async () => {
    tokenChangedListener?.('fcm_rotated_device_token_99999');
  });
  await waitFor(() =>
    expect(pushDevicesApi.register).toHaveBeenCalledWith('3e17c183-38a9-4b5c-b953-000000000777', {
      platform: 'android',
      provider: 'fcm',
      push_token: 'fcm_rotated_device_token_99999',
    }),
  );

  // Test notification triggers backend delivery endpoint.
  fireEvent.press(screen.getByText('Send Test'));
  await waitFor(() =>
    expect(screen.getByTestId('feedback')).toHaveTextContent(
      'Test notification sent to this device.',
    ),
  );

  // Sign-out unregisters device from backend and deletes local FCM token.
  fireEvent.press(screen.getByText('Sign Out'));
  await waitFor(() => expect(onSignOutResult).toHaveBeenCalledWith(true));
  expect(pushDevicesApi.unregister).toHaveBeenCalledWith('3e17c183-38a9-4b5c-b953-000000000777');
  expect(deleteLocalDevicePushToken).toHaveBeenCalled();
});

test('denying permission or choosing Not now does not break app usage', async () => {
  jest.mocked(requestPushPermission).mockResolvedValue('denied');
  mount();

  expect(await screen.findByText('Stay updated with Kinetix')).toBeTruthy();
  fireEvent.press(screen.getByText('Enable notifications'));

  await waitFor(() => expect(requestPushPermission).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByText('Stay updated with Kinetix')).toBeNull());
  expect(pushDevicesApi.register).not.toHaveBeenCalled();
  expect(screen.getByTestId('status')).toHaveTextContent('denied:unregistered');

  // Re-opening manually and tapping Not now records dismissal cleanly.
  fireEvent.press(screen.getByText('Open Prompt'));
  expect(await screen.findByText('Stay updated with Kinetix')).toBeTruthy();
  fireEvent.press(screen.getByText('Not now'));
  await waitFor(() =>
    expect(pushDeviceStorage.setPromptDecision).toHaveBeenCalledWith(42, 'dismissed'),
  );
  await waitFor(() => expect(screen.queryByText('Stay updated with Kinetix')).toBeNull());
});

test('blocked OS permission offers system settings and failed server sign-out blocks unsafe logout', async () => {
  jest.mocked(getPushPermissionState).mockResolvedValue('granted');
  const onSignOutResult = jest.fn();
  mount(onSignOutResult);

  await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('granted:registered'));

  // Transient 503 during sign-out prevents silent credential wipe while device remains registered.
  jest.mocked(pushDevicesApi.unregister).mockRejectedValueOnce(new ApiError(503));
  fireEvent.press(screen.getByText('Sign Out'));
  await waitFor(() => expect(onSignOutResult).toHaveBeenCalledWith(false));

  // Expired session (401) still cleans up local token and allows sign-out to finish.
  onSignOutResult.mockClear();
  jest.mocked(pushDevicesApi.unregister).mockRejectedValueOnce(new ApiError(401));
  fireEvent.press(screen.getByText('Sign Out'));
  await waitFor(() => expect(onSignOutResult).toHaveBeenCalledWith(true));

  // Opening prompt when blocked shows Open settings action.
  jest.mocked(requestPushPermission).mockResolvedValue('blocked');
  fireEvent.press(screen.getByText('Open Prompt'));
  fireEvent.press(await screen.findByText('Enable notifications'));
  fireEvent.press(await screen.findByText('Open settings'));
  await waitFor(() => expect(openPushNotificationSettings).toHaveBeenCalled());
});
