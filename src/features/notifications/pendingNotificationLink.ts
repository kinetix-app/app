/**
 * Remembers a notification deep link opened while the user is still signing in,
 * so the recipient's destination opens once authentication completes.
 */
let pendingUrl: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function rememberNotificationUrl(url: string | null | undefined) {
  if (!url || pendingUrl === url) return;
  if (!url.includes('friendRecipient=') && !url.includes('notificationKind=')) return;
  pendingUrl = url;
  notify();
}

export function pendingNotificationUrl() {
  return pendingUrl;
}

export function clearNotificationUrl(expected?: string) {
  if (pendingUrl === null) return;
  if (expected !== undefined && pendingUrl !== expected) return;
  pendingUrl = null;
  notify();
}

export function subscribeNotificationUrl(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
