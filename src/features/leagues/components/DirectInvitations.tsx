import React, { useState } from 'react';
import { Text } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DirectInvitationDetailShell,
  IncomingInvitationCards,
  InviteFriendsDialog,
  useIncomingInvitations,
  useInviteFriendsModal,
} from '@/components/DirectInvitationWidgets';
import { IconButton } from '@/components/IconButton';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { textStyles, usePalette } from '@/theme/tokens';
import { leaguesApi } from '../api';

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
  const { open, openModal, closeModal, friends, invitingId, sendError, invite } =
    useInviteFriendsModal({
      queryKey: invitableFriendsKey(accountId, leagueId ?? 0),
      enabled: Boolean(leagueId),
      queryFn: (signal) => leaguesApi.invitableFriends(leagueId!, signal),
      inviteFn: (userId) => leaguesApi.inviteFriend(leagueId!, userId),
      formatError: () => t('directInvitations.couldNotSendInvitation'),
    });

  if (!leagueId) return null;

  return (
    <>
      <IconButton
        label={t('directInvitations.inviteFriends')}
        icon="person-add-outline"
        variant="positive"
        onPress={openModal}
      />
      <InviteFriendsDialog
        accountId={accountId}
        open={open}
        onClose={closeModal}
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
  const { incoming, busyId, error, accept, decline } = useIncomingInvitations({
    accountId,
    queryKey: leagueDirectInvitationsKey(accountId),
    enabled: typeof leaguesApi.incomingDirectInvitations === 'function',
    queryFn: (signal) => leaguesApi.incomingDirectInvitations(signal),
    acceptFn: (invitationId) => leaguesApi.acceptDirectInvitation(invitationId),
    declineFn: (invitationId) => leaguesApi.declineDirectInvitation(invitationId),
    onAccepted: (league) => {
      cache.setQueryData(['leagues', accountId, league.id], league);
      void cache.invalidateQueries({ queryKey: ['leagues', accountId] });
      onJoined?.(league.id);
    },
    formatAcceptError: () => t('directInvitations.couldNotRespondInvitation'),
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
