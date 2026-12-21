import React, { useState } from 'react';
import { Text } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DirectInvitationDetailShell,
  IncomingInvitationCards,
  InviteFriendsDialog,
} from '@/components/DirectInvitationWidgets';
import { IconButton } from '@/components/IconButton';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { textStyles, usePalette } from '@/theme/tokens';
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
    <DirectInvitationDetailShell
      accountId={accountId}
      headerTitle={t('directInvitations.leagueInvitationTitle')}
      busy={busy}
      onBack={onBack}
      isPending={query.isPending}
      isError={query.isError}
      notFound={notFound}
      onRetry={() => void query.refetch()}
      card={
        data
          ? {
              person: data.inviter,
              title: data.league_name,
              subtitle: `${t('directInvitations.invitedBy', {
                name: data.inviter.display_name ?? '—',
              })} · ${t('directInvitations.membersCount', { count: data.member_count })}`,
              extra: data.description ? (
                <Text style={[textStyles.body, { color: p.ink }]}>{data.description}</Text>
              ) : null,
              actionError,
              alreadyAccepted: data.already_member || data.status === 'accepted',
              openLabel: t('directInvitations.openLeague'),
              onOpen: () => (onAccepted ? onAccepted(data.league_id) : onBack()),
              declined: data.status === 'declined',
              acceptLabel: t('directInvitations.joinLeague'),
              acceptPending: accept.isPending,
              acceptingLabel: t('directInvitations.accepting'),
              declinePending: decline.isPending,
              onAccept: () => accept.mutate(),
              onDecline: () => decline.mutate(),
            }
          : null
      }
    />
  );
}
