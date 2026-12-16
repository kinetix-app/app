import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { getApiBaseUrl } from '@/config/environment';
import { authService } from '@/services/authService';
import { jamKey, jamProgressKey } from './api';
import { jamLiveMessageSchema, type JamLiveMessage, type JamProgress } from './schemas';

/** Close codes after which reconnecting cannot help. */
const FINAL_CLOSE_CODES = new Set([4401, 4403, 4404]);
const PING_MS = 25_000;
const MAX_RETRY_MS = 30_000;

/** The Jam's live socket URL: the API origin with ws:// or wss://. */
export function jamLiveUrl(baseUrl: string, jamId: number) {
  return `${baseUrl.replace(/^http/, 'ws')}/api/v1/jams/${jamId}/live`;
}

/** Replace (or add) one participant's results in the cached progress. */
export function withParticipant(
  progress: JamProgress | undefined,
  participant: JamProgress['participants'][number],
): JamProgress | undefined {
  if (!progress) return progress;
  const index = progress.participants.findIndex((item) => item.person.id === participant.person.id);
  const participants = [...progress.participants];
  if (index === -1) participants.push(participant);
  else participants[index] = participant;
  return { participants };
}

/**
 * Follow a Jam live (Kinetix-038): the server pushes each saved set, finish, join and end.
 * Every (re)connection starts with a full snapshot, so nothing missed while offline stays
 * stale. Returns whether the socket is connected; callers keep polling while it is not.
 */
export function useJamLive(accountId: number, jamId: number, enabled: boolean) {
  const cache = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const baseUrl = getApiBaseUrl();
    if (!enabled || !baseUrl || typeof WebSocket === 'undefined') return;
    let socket: WebSocket | null = null;
    let stopped = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;

    function apply(message: JamLiveMessage) {
      if (message.type === 'pong') return;
      const detailKey = jamKey(accountId, jamId);
      const progressKey = jamProgressKey(accountId, jamId);
      // A request started before this push must not overwrite it with older data.
      void Promise.all([
        cache.cancelQueries({ queryKey: detailKey, exact: true }, { revert: false }),
        cache.cancelQueries({ queryKey: progressKey, exact: true }, { revert: false }),
      ]).then(() => {
        if (message.type === 'participant') {
          cache.setQueryData<JamProgress>(progressKey, (current) =>
            withParticipant(current, message.participant),
          );
        } else {
          cache.setQueryData(detailKey, message.jam);
          cache.setQueryData(progressKey, message.progress);
        }
      });
    }

    function connect() {
      const current = new WebSocket(jamLiveUrl(baseUrl!, jamId));
      socket = current;
      current.onopen = () => {
        void authService.getAuthorizationHeader().then((authorization) => {
          if (stopped || socket !== current || current.readyState !== WebSocket.OPEN) return;
          current.send(JSON.stringify({ type: 'auth', authorization: authorization ?? '' }));
        });
      };
      current.onmessage = (event) => {
        let data: unknown;
        try {
          data = JSON.parse(String(event.data));
        } catch {
          return;
        }
        const parsed = jamLiveMessageSchema.safeParse(data);
        if (!parsed.success) return;
        if (parsed.data.type === 'snapshot') {
          attempt = 0;
          setConnected(true);
          clearInterval(ping);
          ping = setInterval(() => current.send(JSON.stringify({ type: 'ping' })), PING_MS);
        }
        apply(parsed.data);
      };
      current.onclose = (event) => {
        clearInterval(ping);
        if (socket !== current) return;
        socket = null;
        setConnected(false);
        if (stopped || FINAL_CLOSE_CODES.has(event.code)) return;
        const delay = Math.min(1000 * 2 ** attempt, MAX_RETRY_MS);
        attempt += 1;
        retry = setTimeout(connect, delay);
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket?.close();
      socket = null;
      setConnected(false);
    };
  }, [accountId, cache, enabled, jamId]);

  return connected;
}
