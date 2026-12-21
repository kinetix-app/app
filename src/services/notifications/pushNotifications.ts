import { NativeModule, requireOptionalNativeModule, type EventSubscription } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';
import { getFirebaseClientConfig, type FirebaseClientConfig } from '@/config/environment';

export type PushPermissionState = 'granted' | 'denied' | 'blocked';

export type PushTokenChangedEvent = {
  token: string;
};

export type PushMessageReceivedEvent = {
  title: string | null;
  body: string | null;
  data: Record<string, string>;
};

type NativePushEvents = {
  onPushTokenChanged: (event: PushTokenChangedEvent) => void;
  onPushNotificationReceived: (event: PushMessageReceivedEvent) => void;
};

declare class NativePushNotificationsModule extends NativeModule<NativePushEvents> {
  ensureDefaultChannel(name: string, description: string): Promise<void>;
  isFirebaseConfigured(config: FirebaseClientConfig | null): Promise<boolean>;
  areNotificationsEnabled(): Promise<boolean>;
  openNotificationSettings(): Promise<void>;
  getDevicePushToken(config: FirebaseClientConfig | null): Promise<string | null>;
  deleteDevicePushToken(): Promise<void>;
}

const MODULE_NAME = 'KinetixPushNotifications';

function getNativeModule(): NativePushNotificationsModule | null {
  if (Platform.OS !== 'android') return null;
  return requireOptionalNativeModule<NativePushNotificationsModule>(MODULE_NAME);
}

export function isAndroidPushSupported(): boolean {
  return getNativeModule() !== null;
}

export async function ensurePushDefaultChannel(name: string, description: string): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  await native.ensureDefaultChannel(name, description);
}

export async function getPushPermissionState(): Promise<PushPermissionState> {
  const native = getNativeModule();
  if (!native) return 'denied';
  if (typeof Platform.Version === 'number' && Platform.Version >= 33) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (permission) {
      const granted = await PermissionsAndroid.check(permission);
      if (!granted) return 'denied';
    }
  }
  const enabled = await native.areNotificationsEnabled();
  return enabled ? 'granted' : 'blocked';
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  const native = getNativeModule();
  if (!native) return 'denied';
  if (typeof Platform.Version === 'number' && Platform.Version >= 33) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (permission) {
      const already = await PermissionsAndroid.check(permission);
      if (!already) {
        const result = await PermissionsAndroid.request(permission);
        if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return 'blocked';
        if (result !== PermissionsAndroid.RESULTS.GRANTED) return 'denied';
      }
    }
  }
  const enabled = await native.areNotificationsEnabled();
  return enabled ? 'granted' : 'blocked';
}

export async function openPushNotificationSettings(): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  await native.openNotificationSettings();
}

export async function isPushFirebaseConfigured(): Promise<boolean> {
  const native = getNativeModule();
  if (!native) return false;
  return await native.isFirebaseConfigured(getFirebaseClientConfig());
}

export async function fetchDevicePushToken(): Promise<string | null> {
  const native = getNativeModule();
  if (!native) return null;
  return await native.getDevicePushToken(getFirebaseClientConfig());
}

export async function deleteLocalDevicePushToken(): Promise<void> {
  const native = getNativeModule();
  if (!native) return;
  await native.deleteDevicePushToken();
}

export function subscribePushTokenChanges(listener: (token: string) => void): () => void {
  const native = getNativeModule();
  if (!native) return () => {};
  const sub: EventSubscription = native.addListener('onPushTokenChanged', (event) => {
    if (event?.token) listener(event.token);
  });
  return () => {
    sub.remove();
  };
}

export function subscribePushNotifications(
  listener: (event: PushMessageReceivedEvent) => void,
): () => void {
  const native = getNativeModule();
  if (!native) return () => {};
  const sub: EventSubscription = native.addListener('onPushNotificationReceived', (event) => {
    if (event) listener(event);
  });
  return () => {
    sub.remove();
  };
}
