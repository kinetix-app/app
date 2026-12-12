import { NativeModule, requireOptionalNativeModule, type EventSubscription } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

export type WorkoutNotificationMode = 'empty' | 'exercise_pending' | 'exercise_completed';

export type WorkoutNotificationPayload = {
  mode: WorkoutNotificationMode;
  channelName: string;
  channelDescription: string;
  sessionName: string;
  startedAtMs: number;
  endedAtMs: number | null;
  exerciseName: string | null;
  exerciseImageUrl: string | null;
  setProgressText: string | null;
  previousValuesText: string | null;
  statusText: string | null;
  slotId: string | null;
  setId: string | null;
  canSaveSet: boolean;
  saveButtonLabel: string | null;
  saving: boolean;
};

export type WorkoutNotificationSaveSetEvent = {
  slotId: string;
  setId: string;
  actionId: string;
};

type WorkoutNotificationNativeEvents = {
  onSaveSetAction: (event: WorkoutNotificationSaveSetEvent) => void;
};

declare class NativeWorkoutNotificationModule extends NativeModule<WorkoutNotificationNativeEvents> {
  syncNotification(payload: WorkoutNotificationPayload): Promise<void>;
  dismissNotification(): Promise<void>;
  completeAction(actionId: string): Promise<void>;
  areNotificationsEnabled(): Promise<boolean>;
}

const MODULE_NAME = 'KinetixWorkoutNotification';

function getNativeModule(): NativeWorkoutNotificationModule | null {
  if (Platform.OS !== 'android') return null;
  return requireOptionalNativeModule<NativeWorkoutNotificationModule>(MODULE_NAME);
}

export function isWorkoutNotificationSupported(): boolean {
  return getNativeModule() !== null;
}

export async function ensureWorkoutNotificationPermission(): Promise<boolean> {
  const native = getNativeModule();
  if (!native) return false;
  if (typeof Platform.Version === 'number' && Platform.Version >= 33) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (permission) {
      const alreadyGranted = await PermissionsAndroid.check(permission);
      if (alreadyGranted) return true;
      const result = await PermissionsAndroid.request(permission);
      return result === PermissionsAndroid.RESULTS.GRANTED;
    }
  }
  return await native.areNotificationsEnabled();
}

export async function syncWorkoutNotification(payload: WorkoutNotificationPayload): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  await native.syncNotification(payload);
}

export async function dismissWorkoutNotification(): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  await native.dismissNotification();
}

export async function completeWorkoutNotificationAction(actionId: string): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  await native.completeAction(actionId);
}

export function subscribeWorkoutNotificationSaveSet(
  listener: (event: WorkoutNotificationSaveSetEvent) => void,
): () => void {
  const native = getNativeModule();
  if (!native) return () => {};
  const subscription: EventSubscription = native.addListener('onSaveSetAction', listener);
  return () => {
    subscription.remove();
  };
}
