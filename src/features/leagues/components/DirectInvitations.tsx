import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppAction } from '@/components/AppAction';
import { IncomingInvitationCards, InviteFriendsDialog } from '@/components/DirectInvitationWidgets';
import { IconButton } from '@/components/IconButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PersonAvatar } from '@/features/friends';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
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
      <InviteFriendsDialog
        accountId={accountId}
        open={open}
        onClose={() => setOpen(false)}
        isPending={friends.isPending}
        isError={friends.isError}
        data={friends.data}
        onRetry={() => void friends.refetch()}
        invitingId={invitingId}
        sendError={sendError}
        onInvite={(userId) => invite.mutate(userId)}
      />
    </>
  );
}

export function IncomingLeagueInvitations({ accountId, onJoined }: InvitationProps) {
  const language = useLanguage();
  const t = getTranslation(language);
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

  return (
    <IncomingInvitationCards
      accountId={accountId}
      heading={t('directInvitations.pendingLeagueInvitations')}
      error={error}
      items={(incoming.data ?? []).map((item) => ({
        id: item.id,
        title: item.league_name,
        subtitle: t('directInvitations.invitedBy', {
          name: item.inviter.display_name ?? '—',
        }),
        person: item.inviter,
      }))}
      busyId={busyId}
      acceptPending={accept.isPending}
      declinePending={decline.isPending}
      acceptLabel={t('directInvitations.joinLeague')}
      acceptingLabel={t('directInvitations.accepting')}
      onAccept={(id) => accept.mutate(id)}
      onDecline={(id) => decline.mutate(id)}
    />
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
