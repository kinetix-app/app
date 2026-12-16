export function resolveApiBaseUrl(value: string | undefined): string | undefined {
  const candidate = value?.trim();
  if (!candidate) return undefined;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('EXPO_PUBLIC_API_URL must be an absolute HTTP or HTTPS URL.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('EXPO_PUBLIC_API_URL must use HTTP or HTTPS.');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error(
      'EXPO_PUBLIC_API_URL must not contain credentials, query parameters or fragments.',
    );
  }

  return url.toString().replace(/\/$/, '');
}

export function getApiBaseUrl(): string | undefined {
  return resolveApiBaseUrl(process.env.EXPO_PUBLIC_API_URL);
}

export function resolveClerkPublishableKey(
  value: string | undefined,
  development = true,
): string | undefined {
  const key = value?.trim();
  if (!key) return undefined;
  if (!/^pk_(test|live)_[A-Za-z0-9+/=_-]+$/.test(key)) {
    throw new Error('EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY must be a Clerk publishable key.');
  }
  if (!development && !key.startsWith('pk_live_')) {
    throw new Error('Release builds require a production Clerk publishable key.');
  }
  return key;
}

export function getClerkPublishableKey(): string | undefined {
  return resolveClerkPublishableKey(
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
    typeof __DEV__ !== 'undefined' && __DEV__,
  );
}

export type AuthMode = 'basic' | 'clerk';

export function resolveAuthMode(value: string | undefined, development: boolean): AuthMode {
  const mode = value?.trim() || (development ? 'basic' : 'clerk');
  if (mode !== 'basic' && mode !== 'clerk') {
    throw new Error('EXPO_PUBLIC_AUTH_MODE must be basic or clerk.');
  }
  if (mode === 'basic' && !development) {
    throw new Error('Basic auth is only available in development builds.');
  }
  return mode;
}

export function getAuthMode(): AuthMode {
  return resolveAuthMode(
    process.env.EXPO_PUBLIC_AUTH_MODE,
    typeof __DEV__ !== 'undefined' && __DEV__,
  );
}

/** engine: real on-device analysis where a pose source exists (the web today); demo: placeholders. */
export type FormCheckAnalyzerMode = 'engine' | 'demo';

export function resolveFormCheckAnalyzer(value: string | undefined): FormCheckAnalyzerMode {
  const mode = value?.trim() || 'engine';
  if (mode !== 'engine' && mode !== 'demo') {
    throw new Error('EXPO_PUBLIC_FORM_CHECK_ANALYZER must be engine or demo.');
  }
  return mode;
}

export function getFormCheckAnalyzer(): FormCheckAnalyzerMode {
  return resolveFormCheckAnalyzer(process.env.EXPO_PUBLIC_FORM_CHECK_ANALYZER);
}

export type FirebaseClientConfig = {
  projectId: string;
  appId: string;
  apiKey: string;
  messagingSenderId: string;
};

export function resolveFirebaseClientConfig(input: {
  projectId?: string;
  appId?: string;
  apiKey?: string;
  messagingSenderId?: string;
}): FirebaseClientConfig | null {
  const projectId = input.projectId?.trim() ?? '';
  const appId = input.appId?.trim() ?? '';
  const apiKey = input.apiKey?.trim() ?? '';
  const messagingSenderId = input.messagingSenderId?.trim() ?? '';
  const values = [projectId, appId, apiKey, messagingSenderId];
  if (values.every((item) => !item)) return null;
  if (values.some((item) => !item)) {
    throw new Error(
      'Set all EXPO_PUBLIC_FIREBASE_PROJECT_ID, EXPO_PUBLIC_FIREBASE_APP_ID, EXPO_PUBLIC_FIREBASE_API_KEY and EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID variables together, or leave all blank.',
    );
  }
  return { projectId, appId, apiKey, messagingSenderId };
}

export function getFirebaseClientConfig(): FirebaseClientConfig | null {
  return resolveFirebaseClientConfig({
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  });
}

export const DEFAULT_MAX_IMAGE_UPLOAD_MB = 5;
const MIN_MAX_IMAGE_UPLOAD_MB = 1;
const MAX_MAX_IMAGE_UPLOAD_MB = 50;

export function resolveMaxImageUploadMb(value: string | undefined): number {
  const candidate = value?.trim();
  if (!candidate) return DEFAULT_MAX_IMAGE_UPLOAD_MB;
  if (!/^\d+$/.test(candidate)) {
    throw new Error('EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB must be a whole number from 1 to 50.');
  }
  const parsed = Number(candidate);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MIN_MAX_IMAGE_UPLOAD_MB ||
    parsed > MAX_MAX_IMAGE_UPLOAD_MB
  ) {
    throw new Error('EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB must be a whole number from 1 to 50.');
  }
  return parsed;
}

export function getMaxImageUploadMb(): number {
  return resolveMaxImageUploadMb(process.env.EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB);
}

export function getMaxImageUploadBytes(): number {
  return getMaxImageUploadMb() * 1024 * 1024;
}
