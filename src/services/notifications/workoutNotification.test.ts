import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import {
  completeWorkoutNotificationAction,
  dismissWorkoutNotification,
  ensureWorkoutNotificationPermission,
  isWorkoutNotificationSupported,
  subscribeWorkoutNotificationSaveSet,
  syncWorkoutNotification,
  type WorkoutNotificationPayload,
} from './workoutNotification';

jest.mock('expo', () => ({
  requireOptionalNativeModule: jest.fn(),
}));

const samplePayload: WorkoutNotificationPayload = {
  mode: 'empty',
  channelName: 'Active workout',
  channelDescription: 'Shows active workout.',
  sessionName: 'Workout',
  startedAtMs: 1_700_000_000_000,
  endedAtMs: null,
  exerciseName: null,
  exerciseImageUrl: null,
  setProgressText: null,
  previousValuesText: null,
  statusText: 'Add an exercise to get started',
  slotId: null,
  setId: null,
  canSaveSet: false,
  saveButtonLabel: null,
  saving: false,
};

describe('workoutNotification platform adapter', () => {
  const originalOS = Platform.OS;
  const originalVersion = Platform.Version;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    Object.defineProperty(Platform, 'Version', { value: originalVersion, configurable: true });
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  test('returns unsupported and safely no-ops on non-Android platforms', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(isWorkoutNotificationSupported()).toBe(false);
    expect(await ensureWorkoutNotificationPermission()).toBe(false);
    await expect(syncWorkoutNotification(samplePayload)).resolves.toBeUndefined();
    await expect(dismissWorkoutNotification()).resolves.toBeUndefined();
    await expect(completeWorkoutNotificationAction('act-1')).resolves.toBeUndefined();
    const unsubscribe = subscribeWorkoutNotificationSaveSet(jest.fn());
    expect(() => unsubscribe()).not.toThrow();
    expect(requireOptionalNativeModule).not.toHaveBeenCalled();
  });

  test('forwards native calls and requests POST_NOTIFICATIONS on Android 13+', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    Object.defineProperty(Platform, 'Version', { value: 35, configurable: true });

    const remove = jest.fn();
    const nativeMock = {
      syncNotification: jest.fn().mockResolvedValue(undefined),
      dismissNotification: jest.fn().mockResolvedValue(undefined),
      completeAction: jest.fn().mockResolvedValue(undefined),
      areNotificationsEnabled: jest.fn().mockResolvedValue(true),
      addListener: jest.fn().mockReturnValue({ remove }),
    };
    jest.mocked(requireOptionalNativeModule).mockReturnValue(nativeMock as never);
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);

    expect(isWorkoutNotificationSupported()).toBe(true);
    expect(await ensureWorkoutNotificationPermission()).toBe(true);
    expect(PermissionsAndroid.request).toHaveBeenCalledWith(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );

    await syncWorkoutNotification(samplePayload);
    expect(nativeMock.syncNotification).toHaveBeenCalledWith(samplePayload);

    await completeWorkoutNotificationAction('act-42');
    expect(nativeMock.completeAction).toHaveBeenCalledWith('act-42');

    await dismissWorkoutNotification();
    expect(nativeMock.dismissNotification).toHaveBeenCalled();

    const listener = jest.fn();
    const unsubscribe = subscribeWorkoutNotificationSaveSet(listener);
    expect(nativeMock.addListener).toHaveBeenCalledWith('onSaveSetAction', listener);
    unsubscribe();
    expect(remove).toHaveBeenCalled();
  });
});
