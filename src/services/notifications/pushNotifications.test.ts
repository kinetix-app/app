import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import {
  deleteLocalDevicePushToken,
  ensurePushDefaultChannel,
  fetchDevicePushToken,
  getPushPermissionState,
  isAndroidPushSupported,
  isPushFirebaseConfigured,
  openPushNotificationSettings,
  requestPushPermission,
  subscribePushNotifications,
  subscribePushTokenChanges,
} from './pushNotifications';

jest.mock('expo', () => ({
  requireOptionalNativeModule: jest.fn(),
}));

describe('pushNotifications platform adapter', () => {
  const originalOS = Platform.OS;
  const originalVersion = Platform.Version;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    Object.defineProperty(Platform, 'Version', { value: originalVersion, configurable: true });
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  test('no-ops safely on non-Android platforms', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(isAndroidPushSupported()).toBe(false);
    expect(await getPushPermissionState()).toBe('denied');
    expect(await requestPushPermission()).toBe('denied');
    expect(await isPushFirebaseConfigured()).toBe(false);
    expect(await fetchDevicePushToken()).toBeNull();
    await expect(ensurePushDefaultChannel('General', 'Updates')).resolves.toBeUndefined();
    await expect(openPushNotificationSettings()).resolves.toBeUndefined();
    await expect(deleteLocalDevicePushToken()).resolves.toBeUndefined();
    const unsub = subscribePushTokenChanges(jest.fn());
    expect(() => unsub()).not.toThrow();
  });

  test('handles Android 13+ permission states, token lifecycle, and listeners', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    Object.defineProperty(Platform, 'Version', { value: 35, configurable: true });

    const callbacks: { token?: (event: { token: string }) => void } = {};
    const remove = jest.fn();
    const nativeMock = {
      ensureDefaultChannel: jest.fn().mockResolvedValue(undefined),
      isFirebaseConfigured: jest.fn().mockResolvedValue(true),
      areNotificationsEnabled: jest.fn().mockResolvedValue(true),
      openNotificationSettings: jest.fn().mockResolvedValue(undefined),
      getDevicePushToken: jest.fn().mockResolvedValue('fcm_test_token_123456789'),
      deleteDevicePushToken: jest.fn().mockResolvedValue(undefined),
      addListener: jest.fn((_name: string, cb: (event: { token: string }) => void) => {
        callbacks.token = cb;
        return { remove };
      }),
    };
    jest.mocked(requireOptionalNativeModule).mockReturnValue(nativeMock as never);

    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValueOnce(false);
    expect(await getPushPermissionState()).toBe('denied');

    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValueOnce(false);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValueOnce(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
    expect(await requestPushPermission()).toBe('blocked');

    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValueOnce(false);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValueOnce(PermissionsAndroid.RESULTS.GRANTED);
    expect(await requestPushPermission()).toBe('granted');

    await ensurePushDefaultChannel('General', 'Updates');
    expect(nativeMock.ensureDefaultChannel).toHaveBeenCalledWith('General', 'Updates');

    expect(await isPushFirebaseConfigured()).toBe(true);
    expect(await fetchDevicePushToken()).toBe('fcm_test_token_123456789');

    await openPushNotificationSettings();
    expect(nativeMock.openNotificationSettings).toHaveBeenCalled();

    await deleteLocalDevicePushToken();
    expect(nativeMock.deleteDevicePushToken).toHaveBeenCalled();

    const listener = jest.fn();
    const unsub = subscribePushTokenChanges(listener);
    callbacks.token?.({ token: 'rotated_token_987654321' });
    expect(listener).toHaveBeenCalledWith('rotated_token_987654321');
    unsub();
    expect(remove).toHaveBeenCalled();

    const msgListener = jest.fn();
    const unsubMsg = subscribePushNotifications(msgListener);
    callbacks.token?.({ title: 'Hi', body: 'There', data: {} } as never);
    expect(msgListener).toHaveBeenCalledWith({ title: 'Hi', body: 'There', data: {} });
    unsubMsg();
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
