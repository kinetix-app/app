/**
 * A Jam link opened before or while the app shell is showing (for example before signing in).
 * The /jam/{token} route remembers it; the shell opens it once and then clears it.
 */
let pending: string | null = null;
let pendingId: number | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function rememberJamLink(token: string) {
  if (pending === token) return;
  pending = token;
  notify();
}

export function pendingJamLink() {
  return pending;
}

export function clearJamLink() {
  if (pending === null) return;
  pending = null;
  notify();
}

export function rememberOpenJam(jamId: number) {
  if (pendingId === jamId) return;
  pendingId = jamId;
  notify();
}

export function pendingOpenJam() {
  return pendingId;
}

export function clearOpenJam() {
  if (pendingId === null) return;
  pendingId = null;
  notify();
}

export function subscribeJamLink(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
