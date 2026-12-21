import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Linking,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { InitialAvatar } from '@/components/InitialAvatar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { subscribePushNotifications } from '@/services/notifications/pushNotifications';
import { inboxApi } from './api';
import type { Notification } from './schemas';
import { useLanguage } from '@/i18n/Language';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { IconButton } from '@/features/training/components/ui';
import { PersonScreen } from '@/features/friends';
import { CommentsScreen } from '@/features/feed/components/CommentsScreen';
import { LeaguesScreen } from '@/features/leagues';
import { DirectInvitationDetail } from '@/features/leagues/components/DirectInvitations';
import { LeagueNotificationResult } from '@/features/leagues/components/LeagueNotificationResult';
import { JamDirectInvitationDetail } from '@/features/jams/components/JamDirectInvitations';
import { JamScreen, type JamWorkoutActions } from '@/features/jams/components/JamScreen';
import { rememberOpenJam } from '@/features/jams/pendingLink';
import {
  clearNotificationUrl,
  pendingNotificationUrl,
  subscribeNotificationUrl,
} from './pendingNotificationLink';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

function notificationTime(value: string, es: boolean) {
  const date = new Date(value);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return es ? 'Ahora' : 'Just now';
  if (minutes < 60) return es ? `Hace ${minutes} min` : `${minutes}m ago`;
  if (minutes < 1440)
    return es ? `Hace ${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)}h ago`;
  return date.toLocaleDateString(es ? 'es' : 'en', { day: 'numeric', month: 'short' });
}

const eventIcons: Record<string, React.ComponentProps<typeof Feather>['name']> = {
  post_like: 'heart',
  post_comment: 'message-circle',
  friend_request: 'user-plus',
  friend_accepted: 'user-check',
  league: 'award',
  league_invitation: 'award',
  league_accepted: 'award',
  league_round_result: 'award',
  league_penalty: 'award',
  jam: 'users',
  jam_invitation: 'users',
  jam_ended: 'users',
};

const closedJamWorkoutActions: JamWorkoutActions = {
  activeDraft: false,
  available: false,
  start: async () => false,
  resume: () => {},
};

export function NotificationInbox({
  accountId,
  onVisibleChange,
}: {
  accountId: number;
  onVisibleChange?: (visible: boolean) => void;
}) {
  const es = useLanguage() === 'es';
  const p = usePalette();
  const cache = useQueryClient();
  const key = ['notifications', accountId];
  const [visible, setVisible] = useState(false);
  const [target, setTarget] = useState<Notification | null>(null);
  useEffect(() => {
    const refresh = () => {
      void cache.invalidateQueries({ queryKey: ['notifications', accountId] });
    };
    const unsubscribePush = subscribePushNotifications(refresh);
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      unsubscribePush();
      appStateSub?.remove?.();
    };
  }, [accountId, cache]);
  useEffect(() => {
    onVisibleChange?.(visible);
    return () => onVisibleChange?.(false);
  }, [visible, onVisibleChange]);
  useEffect(() => {
    const open = (url: string | null | undefined) => {
      if (!url) return;
      try {
        const parsed = new URL(url);
        const actor = Number(parsed.searchParams.get('friendActor'));
        const recipient = Number(parsed.searchParams.get('friendRecipient'));
        const kind = parsed.searchParams.get('notificationKind') ?? 'friend_request';
        const postTarget = Number(parsed.searchParams.get('notificationTarget'));
        if (
          ![
            'friend_request',
            'friend_accepted',
            'post_like',
            'post_comment',
            'league',
            'league_invitation',
            'league_accepted',
            'league_round_result',
            'league_penalty',
            'jam_invitation',
            'jam_ended',
          ].includes(kind)
        )
          return;
        const usesEntityTarget =
          kind.startsWith('post_') ||
          kind.startsWith('league_') ||
          kind.startsWith('jam_') ||
          kind === 'league';
        if (usesEntityTarget && (!Number.isSafeInteger(postTarget) || postTarget <= 0)) return;
        const allowsSystemActor =
          kind === 'league' || kind === 'league_round_result' || kind === 'league_penalty';
        if (
          recipient !== accountId ||
          !Number.isSafeInteger(actor) ||
          actor < 0 ||
          (actor === 0 && !allowsSystemActor)
        )
          return;
        clearNotificationUrl(url);
        setTarget({
          id: 0,
          actor_id: actor === 0 ? null : actor,
          actor_name: null,
          target_id: usesEntityTarget ? postTarget : actor,
          kind,
          created_at: new Date().toISOString(),
          read_at: null,
        });
        setVisible(true);
      } catch {
        /* Ignore unrelated or malformed links. */
      }
    };
    open(pendingNotificationUrl());
    void Linking.getInitialURL().then(open);
    const subscription = Linking.addEventListener('url', ({ url }) => open(url));
    const unsubscribePending = subscribeNotificationUrl(() => open(pendingNotificationUrl()));
    return () => {
      subscription.remove();
      unsubscribePending();
    };
  }, [accountId]);
  const count = useQuery({
    queryKey: [...key, 'count'],
    queryFn: ({ signal }) => inboxApi.count(signal),
    refetchInterval: 30000,
  });
  const inbox = useInfiniteQuery({
    queryKey: [...key, 'list'],
    enabled: visible,
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) => inboxApi.list(pageParam, signal),
    getNextPageParam: (page) => (page.length === 30 ? page[page.length - 1].id : undefined),
  });
  const read = useMutation({
    mutationFn: async (item: Notification | null) => {
      await inboxApi.read(item?.id ?? null);
      return item;
    },
    onSuccess: async (item) => {
      setTarget(item);
      await cache.invalidateQueries({ queryKey: key });
    },
  });
  const events: Record<string, string> = es
    ? {
        friend_request: 'te ha enviado una solicitud de amistad',
        friend_accepted: 'ha aceptado tu amistad',
        post_like: 'ha indicado que le gusta tu publicación',
        post_comment: 'ha comentado tu publicación',
        league: 'hay novedades en tu liga',
        league_invitation: 'te ha invitado a una liga',
        league_accepted: 'ha aceptado tu invitación a la liga',
        league_round_result: 'hay resultados de ronda disponibles',
        league_penalty: 'te ha tocado una penalización',
        jam: 'hay novedades en tu Jam',
        jam_invitation: 'te ha invitado a una Jam',
        jam_ended: 'ha finalizado la Jam para todos',
      }
    : {
        friend_request: 'sent you a friend request',
        friend_accepted: 'accepted your friend request',
        post_like: 'liked your post',
        post_comment: 'commented on your post',
        league: 'there is an update in your league',
        league_invitation: 'invited you to a league',
        league_accepted: 'accepted your league invitation',
        league_round_result: 'round results are ready',
        league_penalty: 'you received a penalty',
        jam: 'there is an update in your Jam',
        jam_invitation: 'invited you to a Jam',
        jam_ended: 'ended the Jam for everyone',
      };
  const back = () => setTarget(null);
  return (
    <>
      <View style={{ position: 'relative' }}>
        <IconButton
          icon={<Feather name="bell" size={24} color={p.ink} />}
          label={`${es ? 'Notificaciones' : 'Notifications'} (${count.data ?? 0})`}
          bare
          onPress={() => {
            setVisible(true);
            void inbox.refetch();
          }}
        />
        {!!count.data && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              minWidth: spacing['space-5'],
              paddingHorizontal: spacing['space-1'],
              borderRadius: radii['radius-pill'],
              backgroundColor: p.brand,
              alignItems: 'center',
            }}
          >
            <Text style={[textStyles.caption, { color: p['on-brand'] }]}>
              {count.data > 99 ? '99+' : count.data}
            </Text>
          </View>
        )}
      </View>
      <Modal visible={visible} onRequestClose={() => (target ? back() : setVisible(false))}>
        <SafeAreaView style={{ flex: 1, backgroundColor: p['surface-100'] }}>
          {target?.kind.startsWith('friend_') ? (
            <PersonScreen accountId={accountId} personId={target.target_id} onBack={back} />
          ) : target?.kind.startsWith('post_') ? (
            <CommentsScreen accountId={accountId} postId={target.target_id} onBack={back} />
          ) : target?.kind === 'league_invitation' ? (
            <DirectInvitationDetail
              accountId={accountId}
              id={target.target_id}
              onBack={back}
              onAccepted={(leagueId) =>
                setTarget((current) =>
                  current ? { ...current, kind: 'league_accepted', target_id: leagueId } : null,
                )
              }
            />
          ) : target?.kind === 'league_round_result' || target?.kind === 'league_penalty' ? (
            <LeagueNotificationResult
              accountId={accountId}
              resultId={target.target_id}
              penalty={target.kind === 'league_penalty'}
              onBack={back}
            />
          ) : target?.kind === 'jam_invitation' ? (
            <JamDirectInvitationDetail
              accountId={accountId}
              id={target.target_id}
              onBack={back}
              onJoined={(jamId) => {
                setVisible(false);
                setTarget(null);
                rememberOpenJam(jamId);
              }}
            />
          ) : target?.kind === 'jam_ended' ? (
            <JamScreen
              accountId={accountId}
              jamId={target.target_id}
              active
              workoutActions={closedJamWorkoutActions}
              onBack={back}
            />
          ) : target?.kind === 'league' || target?.kind === 'league_accepted' ? (
            <>
              <PageHeader
                sticky
                title={es ? 'Liga' : 'League'}
                onBack={back}
                backLabel={es ? 'Volver' : 'Back'}
                navigationLabel={es ? 'Volver' : 'Back'}
              />
              <LeaguesScreen accountId={accountId} initialLeagueId={target.target_id} />
            </>
          ) : (
            <View style={{ flex: 1 }}>
              <PageHeader
                sticky
                title={es ? 'Notificaciones' : 'Notifications'}
                onBack={() => {
                  setVisible(false);
                  setTarget(null);
                }}
                backLabel={es ? 'Volver' : 'Back'}
                navigationLabel={es ? 'Volver' : 'Back'}
              />
              <View style={{ flex: 1, padding: spacing['space-4'], gap: spacing['space-3'] }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing['space-3'],
                  }}
                >
                  <Text style={[textStyles['body-sm'], { flex: 1, color: p['ink-muted'] }]}>
                    {count.data
                      ? es
                        ? `${count.data} sin leer`
                        : `${count.data} unread`
                      : es
                        ? 'Estás al día'
                        : "You're all caught up"}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={es ? 'Marcar todas como leídas' : 'Mark all as read'}
                    accessibilityState={{ disabled: read.isPending || !count.data }}
                    style={({ pressed }) => ({
                      minHeight: sizes['tap-min'],
                      justifyContent: 'center',
                      opacity: pressed || !count.data ? 0.5 : 1,
                    })}
                    disabled={read.isPending || !count.data}
                    onPress={() => read.mutate(null)}
                  >
                    <Text style={[textStyles.label, { color: p.brand }]}>
                      {es ? 'Marcar todas' : 'Mark all as read'}
                    </Text>
                  </Pressable>
                </View>
                {read.isError && (
                  <Text accessibilityRole="alert" style={{ color: p.danger }}>
                    {es
                      ? 'No se pudo marcar como leído. Inténtalo otra vez.'
                      : 'Could not mark as read. Please try again.'}
                  </Text>
                )}
                {target && (
                  <Text style={{ color: p.ink }}>
                    {es
                      ? 'Este contenido ya no está disponible.'
                      : 'This content is no longer available.'}
                  </Text>
                )}
                {inbox.isPending ? (
                  <ActivityIndicator />
                ) : inbox.isError ? (
                  <AppAction
                    label={es ? 'Error al cargar. Reintentar' : 'Could not load. Retry'}
                    variant="neutral"
                    onPress={() => void inbox.refetch()}
                  />
                ) : (
                  <FlatList
                    data={inbox.data?.pages.flat() ?? []}
                    keyExtractor={(item) => String(item.id)}
                    refreshing={inbox.isRefetching}
                    onRefresh={() => void inbox.refetch()}
                    onEndReached={() => {
                      if (inbox.hasNextPage && !inbox.isFetchingNextPage)
                        void inbox.fetchNextPage();
                    }}
                    ListEmptyComponent={
                      <View
                        style={{
                          alignItems: 'center',
                          paddingVertical: spacing['space-12'],
                          gap: spacing['space-4'],
                        }}
                      >
                        <Feather name="bell" size={32} color={p['ink-muted']} />
                        <Text style={[textStyles['title-md'], { color: p.ink }]}>
                          {es ? 'Todo al día' : 'All caught up'}
                        </Text>
                        <Text
                          style={[textStyles.body, { color: p['ink-muted'], textAlign: 'center' }]}
                        >
                          {es
                            ? 'Aquí verás las novedades de tus amigos y tu actividad.'
                            : 'Updates from your friends and activity will appear here.'}
                        </Text>
                      </View>
                    }
                    renderItem={({ item }) => {
                      const systemLeagueResult =
                        (item.kind === 'league' ||
                          item.kind === 'league_round_result' ||
                          item.kind === 'league_penalty') &&
                        !item.actor_name;
                      const labelText = systemLeagueResult
                        ? item.kind === 'league_penalty'
                          ? es
                            ? 'Te ha tocado una penalización'
                            : 'You received a penalty'
                          : es
                            ? 'Los resultados de la ronda están listos'
                            : 'Round results are ready'
                        : `${item.actor_name ?? (es ? 'Una persona' : 'Someone')} ${events[item.kind] ?? item.kind}`;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${labelText}. ${item.read_at ? (es ? 'Leída' : 'Read') : es ? 'Sin leer' : 'Unread'}`}
                          accessibilityState={{ disabled: read.isPending }}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing['space-3'],
                            padding: spacing['space-4'],
                            marginBottom: spacing['space-2'],
                            borderRadius: radii['radius-lg'],
                            borderWidth: 1,
                            borderColor: p.line,
                            backgroundColor: pressed
                              ? p['surface-300']
                              : !item.read_at
                                ? p['surface-200']
                                : p['surface-100'],
                            opacity: read.isPending ? 0.6 : 1,
                          })}
                          disabled={read.isPending}
                          onPress={() => read.mutate(item)}
                        >
                          <View style={{ alignSelf: 'flex-start' }}>
                            <InitialAvatar name={item.actor_name} size={sizes['control-height']} />
                            <View
                              style={{
                                position: 'absolute',
                                bottom: -spacing['space-1'],
                                right: -spacing['space-1'],
                                padding: spacing['space-1'],
                                borderRadius: radii['radius-pill'],
                                backgroundColor: p['surface-300'],
                              }}
                            >
                              <Feather
                                name={eventIcons[item.kind] ?? 'bell'}
                                size={14}
                                color={p.brand}
                              />
                            </View>
                          </View>
                          <View style={{ flex: 1, gap: spacing['space-1'] }}>
                            <Text style={[textStyles.body, { color: p.ink }]}>
                              {systemLeagueResult ? (
                                labelText
                              ) : (
                                <>
                                  <Text style={{ fontWeight: '700' }}>
                                    {item.actor_name ?? (es ? 'Una persona' : 'Someone')}
                                  </Text>{' '}
                                  {events[item.kind] ?? item.kind}
                                </>
                              )}
                            </Text>
                            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                              {notificationTime(item.created_at, es)}
                            </Text>
                          </View>
                          {!item.read_at ? (
                            <View
                              style={{
                                width: spacing['space-2'],
                                height: spacing['space-2'],
                                borderRadius: radii['radius-pill'],
                                backgroundColor: p.brand,
                              }}
                            />
                          ) : (
                            <Feather name="chevron-right" size={16} color={p['ink-muted']} />
                          )}
                        </Pressable>
                      );
                    }}
                  />
                )}
              </View>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
}
