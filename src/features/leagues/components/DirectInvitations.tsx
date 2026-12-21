import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { IconButton } from '@/components/IconButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PersonAvatar } from '@/features/friends';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { leaguesApi } from '../api';
import type { LeagueInvitableFriend } from '../schemas';

type InvitationProps = Readonly<{
  accountId: number;
  leagueId?: number;
  onJoined?: (leagueId: number) => void;
}>;

const leagueDirectInvitationsKey = (accountId: number) =>
  ['leagues', accountId, 'direct-invitations'] as const;

const invitableFriendsKey = (accountId: number, leagueId: number) =>
  ['leagues', accountId, leagueId, 'invitable-friends'] as const;

export function InvitePerson({ accountId, leagueId }: InvitationProps) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [invitingId, setInvitingId] = useState<number | null>(null);
  const [sendError, setSendError] = useState('');

  const friends = useQuery({
    queryKey: invitableFriendsKey(accountId, leagueId ?? 0),
    enabled: open && Boolean(leagueId),
    queryFn: ({ signal }) => leaguesApi.invitableFriends(leagueId!, signal),
  });

  const invite = useMutation({
    mutationFn: (userId: number) => leaguesApi.inviteFriend(leagueId!, userId),
    onMutate: (userId) => {
      setInvitingId(userId);
      setSendError('');
    },
    onSuccess: (_result, userId) => {
      cache.setQueryData<LeagueInvitableFriend[]>(
        invitableFriendsKey(accountId, leagueId!),
        (current) =>
          current?.map((item) =>
            item.user.id === userId ? { ...item, pending_invitation: true } : item,
          ),
      );
      void cache.invalidateQueries({
        queryKey: invitableFriendsKey(accountId, leagueId!),
      });
    },
    onError: () => {
      setSendError(t('directInvitations.couldNotSendInvitation'));
    },
    onSettled: () => {
      setInvitingId(null);
    },
  });

  if (!leagueId) return null;

  return (
    <>
      <IconButton
        label={t('directInvitations.inviteFriends')}
        icon="person-add-outline"
        variant="positive"
        onPress={() => {
          setSendError('');
          setOpen(true);
        }}
      />
      {open ? (
        <AppDialog
          title={t('directInvitations.inviteFriends')}
          closeLabel={t('directInvitations.close')}
          busy={invitingId !== null}
          onClose={() => setOpen(false)}
        >
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {t('directInvitations.inviteFriendsSubtitle')}
          </Text>
          {sendError ? (
            <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
              {sendError}
            </Text>
          ) : null}
          {friends.isPending ? (
            <ActivityIndicator color={p.brand} />
          ) : friends.isError ? (
            <View style={{ gap: spacing['space-3'] }}>
              <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
                {t('directInvitations.couldNotLoadFriends')}
              </Text>
              <AppAction
                compact
                label={t('directInvitations.retry')}
                onPress={() => void friends.refetch()}
              />
            </View>
          ) : !friends.data.length ? (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('directInvitations.noFriendsAvailable')}
            </Text>
          ) : (
            <ScrollView
              style={{ maxHeight: 320 }}
              contentContainerStyle={{ gap: spacing['space-2'] }}
            >
              {friends.data.map((item) => {
                const displayName = item.user.display_name ?? '—';
                const sending = invitingId === item.user.id;
                return (
                  <View
                    key={item.user.id}
                    style={{
                      minHeight: sizes['tap-min'],
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing['space-3'],
                      paddingHorizontal: spacing['space-3'],
                      paddingVertical: spacing['space-2'],
                      borderRadius: radii['radius-md'],
                      borderWidth: 1,
                      borderColor: p.line,
                      backgroundColor: p['surface-300'],
                    }}
                  >
                    <PersonAvatar accountId={accountId} person={item.user} size={40} />
                    <Text numberOfLines={1} style={[textStyles.label, { flex: 1, color: p.ink }]}>
                      {displayName}
                    </Text>
                    {item.pending_invitation ? (
                      <AppAction
                        compact
                        disabled
                        label={t('directInvitations.invited')}
                        onPress={() => {}}
                      />
                    ) : (
                      <AppAction
                        compact
                        variant="positive"
                        disabled={invitingId !== null}
                        label={
                          sending ? t('directInvitations.inviting') : t('directInvitations.invite')
                        }
                        onPress={() => invite.mutate(item.user.id)}
                      />
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}
        </AppDialog>
      ) : null}
    </>
  );
}

export function IncomingLeagueInvitations({ accountId, onJoined }: InvitationProps) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const incomingSupported = typeof leaguesApi.incomingDirectInvitations === 'function';
  const incoming = useQuery({
    queryKey: leagueDirectInvitationsKey(accountId),
    enabled: incomingSupported,
    queryFn: ({ signal }) => leaguesApi.incomingDirectInvitations(signal),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: (invitationId: number) => leaguesApi.acceptDirectInvitation(invitationId),
    onMutate: (invitationId) => {
      setBusyId(invitationId);
      setError('');
    },
    onSuccess: (league) => {
      cache.setQueryData(['leagues', accountId, league.id], league);
      void cache.invalidateQueries({ queryKey: ['leagues', accountId] });
      void cache.invalidateQueries({ queryKey: ['notifications', accountId] });
      onJoined?.(league.id);
    },
    onError: () => {
      setError(t('directInvitations.couldNotRespondInvitation'));
    },
    onSettled: () => {
      setBusyId(null);
    },
  });

  const decline = useMutation({
    mutationFn: (invitationId: number) => leaguesApi.declineDirectInvitation(invitationId),
    onMutate: (invitationId) => {
      setBusyId(invitationId);
      setError('');
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: leagueDirectInvitationsKey(accountId) });
      void cache.invalidateQueries({ queryKey: ['notifications', accountId] });
    },
    onError: () => {
      setError(t('directInvitations.couldNotRespondInvitation'));
    },
    onSettled: () => {
      setBusyId(null);
    },
  });

  if (!incoming.data?.length) return null;

  return (
    <View style={{ gap: spacing['space-3'] }}>
      <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
        {t('directInvitations.pendingLeagueInvitations')}
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {error}
        </Text>
      ) : null}
      {incoming.data.map((item) => {
        const busy = busyId === item.id;
        return (
          <SurfaceCard key={item.id}>
            <View style={{ gap: spacing['space-3'] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] }}>
                <PersonAvatar accountId={accountId} person={item.inviter} size={40} />
                <View style={{ flex: 1, gap: spacing['space-1'] }}>
                  <Text style={[textStyles['title-md'], { color: p.ink }]}>{item.league_name}</Text>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('directInvitations.invitedBy', {
                      name: item.inviter.display_name ?? '—',
                    })}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: spacing['space-2'], flexWrap: 'wrap' }}>
                <AppAction
                  compact
                  variant="primary"
                  disabled={busyId !== null}
                  label={
                    busy && accept.isPending
                      ? t('directInvitations.accepting')
                      : t('directInvitations.joinLeague')
                  }
                  onPress={() => accept.mutate(item.id)}
                />
                <AppAction
                  compact
                  disabled={busyId !== null}
                  label={
                    busy && decline.isPending
                      ? t('directInvitations.declining')
                      : t('directInvitations.decline')
                  }
                  onPress={() => decline.mutate(item.id)}
                />
              </View>
            </View>
          </SurfaceCard>
        );
      })}
    </View>
  );
}

export function DirectInvitationDetail({
  accountId,
  id,
  onBack,
  onAccepted,
}: Readonly<{
  accountId: number;
  id: number;
  onBack: () => void;
  onAccepted?: (leagueId: number) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  const [actionError, setActionError] = useState('');

  const query = useQuery({
    queryKey: [...leagueDirectInvitationsKey(accountId), 'detail', id],
    queryFn: ({ signal }) => leaguesApi.directInvitationDetail(id, signal),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => leaguesApi.acceptDirectInvitation(id),
    onMutate: () => setActionError(''),
    onSuccess: (league) => {
      cache.setQueryData(['leagues', accountId, league.id], league);
      void cache.invalidateQueries({ queryKey: ['leagues', accountId] });
      void cache.invalidateQueries({ queryKey: ['notifications', accountId] });
      if (onAccepted) onAccepted(league.id);
      else void query.refetch();
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError && [404, 409].includes(err.status)
          ? t('directInvitations.invitationUnavailable')
          : t('directInvitations.couldNotRespondInvitation'),
      );
    },
  });

  const decline = useMutation({
    mutationFn: () => leaguesApi.declineDirectInvitation(id),
    onMutate: () => setActionError(''),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: leagueDirectInvitationsKey(accountId) });
      void cache.invalidateQueries({ queryKey: ['notifications', accountId] });
      onBack();
    },
    onError: () => {
      setActionError(t('directInvitations.couldNotRespondInvitation'));
    },
  });

  const busy = accept.isPending || decline.isPending;
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  const data = query.data;

  return (
    <View style={{ flex: 1, padding: spacing['space-4'], gap: spacing['space-4'] }}>
      <ScreenHeader
        title={t('directInvitations.leagueInvitationTitle')}
        leading={
          <IconButton
            icon="arrow-back"
            label={t('directInvitations.back')}
            disabled={busy}
            onPress={onBack}
          />
        }
      />
      {query.isPending ? (
        <ActivityIndicator color={p.brand} />
      ) : query.isError ? (
        <View style={{ gap: spacing['space-3'] }}>
          <Text accessibilityRole="alert" style={[textStyles.body, { color: p['ink-muted'] }]}>
            {notFound
              ? t('directInvitations.invitationUnavailable')
              : t('directInvitations.couldNotRespondInvitation')}
          </Text>
          {!notFound ? (
            <AppAction
              compact
              label={t('directInvitations.retry')}
              onPress={() => void query.refetch()}
            />
          ) : null}
        </View>
      ) : data ? (
        <SurfaceCard>
          <View style={{ gap: spacing['space-3'] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] }}>
              <PersonAvatar accountId={accountId} person={data.inviter} size={48} />
              <View style={{ flex: 1, gap: spacing['space-1'] }}>
                <Text style={[textStyles['title-md'], { color: p.ink }]}>{data.league_name}</Text>
                <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                  {t('directInvitations.invitedBy', {
                    name: data.inviter.display_name ?? '—',
                  })}
                  {' · '}
                  {t('directInvitations.membersCount', { count: data.member_count })}
                </Text>
              </View>
            </View>
            {data.description ? (
              <Text style={[textStyles.body, { color: p.ink }]}>{data.description}</Text>
            ) : null}
            {actionError ? (
              <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
                {actionError}
              </Text>
            ) : null}
            {data.already_member || data.status === 'accepted' ? (
              <AppAction
                variant="primary"
                label={t('directInvitations.openLeague')}
                onPress={() => (onAccepted ? onAccepted(data.league_id) : onBack())}
              />
            ) : data.status === 'declined' ? (
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                {t('directInvitations.declined')}
              </Text>
            ) : (
              <View style={{ flexDirection: 'row', gap: spacing['space-3'], flexWrap: 'wrap' }}>
                <AppAction
                  variant="primary"
                  disabled={busy}
                  label={
                    accept.isPending
                      ? t('directInvitations.accepting')
                      : t('directInvitations.joinLeague')
                  }
                  onPress={() => accept.mutate()}
                />
                <AppAction
                  disabled={busy}
                  label={
                    decline.isPending
                      ? t('directInvitations.declining')
                      : t('directInvitations.decline')
                  }
                  onPress={() => decline.mutate()}
                />
              </View>
            )}
          </View>
        </SurfaceCard>
      ) : null}
    </View>
  );
}
