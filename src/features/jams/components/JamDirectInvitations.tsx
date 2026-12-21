import React, { useState } from 'react';
import { Text } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DirectInvitationDetailShell,
  IncomingInvitationCards,
  InviteFriendsDialog,
} from '@/components/DirectInvitationWidgets';
import { Button } from '@/features/training/components/ui';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { textStyles, usePalette } from '@/theme/tokens';
import { jamKey, jamsApi, jamsKey, jamDirectInvitationsKey, jamInvitableFriendsKey } from '../api';
import type { JamInvitableFriend } from '../schemas';
import { jamErrorMessage, jamTime } from './JamScreen';

export function InviteFriendsToJam({
  accountId,
  jamId,
}: Readonly<{ accountId: number; jamId: number }>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [invitingId, setInvitingId] = useState<number | null>(null);
  const [sendError, setSendError] = useState('');

  const friends = useQuery({
    queryKey: jamInvitableFriendsKey(accountId, jamId),
    enabled: open,
    queryFn: ({ signal }) => jamsApi.invitableFriends(jamId, signal),
  });

  const invite = useMutation({
    mutationFn: (userId: number) => jamsApi.inviteFriend(jamId, userId),
    onMutate: (userId) => {
      setInvitingId(userId);
      setSendError('');
    },
    onSuccess: (_result, userId) => {
      cache.setQueryData<JamInvitableFriend[]>(
        jamInvitableFriendsKey(accountId, jamId),
        (current) =>
          current?.map((item) =>
            item.user.id === userId ? { ...item, pending_invitation: true } : item,
          ),
      );
      void cache.invalidateQueries({ queryKey: jamInvitableFriendsKey(accountId, jamId) });
    },
    onError: (err) => {
      setSendError(jamErrorMessage(err, language));
    },
    onSettled: () => {
      setInvitingId(null);
    },
  });

  return (
    <>
      <Button
        title={t('directInvitations.selectFriends')}
        icon="user-plus"
        secondary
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

export function IncomingJamInvitations({
  accountId,
  onJoined,
}: Readonly<{ accountId: number; onJoined: (jamId: number) => void }>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const cache = useQueryClient();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const incomingSupported = typeof jamsApi.incomingDirectInvitations === 'function';
  const incoming = useQuery({
    queryKey: jamDirectInvitationsKey(accountId),
    enabled: incomingSupported,
    queryFn: ({ signal }) => jamsApi.incomingDirectInvitations(signal),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: (invitationId: number) => jamsApi.acceptDirectInvitation(invitationId),
    onMutate: (invitationId) => {
      setBusyId(invitationId);
      setError('');
    },
    onSuccess: (jam) => {
      cache.setQueryData(jamKey(accountId, jam.id), jam);
      void cache.invalidateQueries({ queryKey: [...jamsKey(accountId), 'list'] });
      void cache.invalidateQueries({ queryKey: jamDirectInvitationsKey(accountId) });
      void cache.invalidateQueries({ queryKey: ['notifications', accountId] });
      onJoined(jam.id);
    },
    onError: (err) => {
      setError(jamErrorMessage(err, language));
    },
    onSettled: () => {
      setBusyId(null);
    },
  });

  const decline = useMutation({
    mutationFn: (invitationId: number) => jamsApi.declineDirectInvitation(invitationId),
    onMutate: (invitationId) => {
      setBusyId(invitationId);
      setError('');
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: jamDirectInvitationsKey(accountId) });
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
      heading={t('directInvitations.pendingJamInvitations')}
      error={error}
      items={(incoming.data ?? []).map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: t('jams.invitedBy', { value1: item.creator.display_name ?? '—' }),
        person: item.creator,
      }))}
      busyId={busyId}
      acceptPending={accept.isPending}
      declinePending={decline.isPending}
      acceptLabel={t('jams.joinJam')}
      acceptingLabel={t('jams.joining')}
      onAccept={(id) => accept.mutate(id)}
      onDecline={(id) => decline.mutate(id)}
    />
  );
}

export function JamDirectInvitationDetail({
  accountId,
  id,
  onBack,
  onJoined,
}: Readonly<{
  accountId: number;
  id: number;
  onBack: () => void;
  onJoined?: (jamId: number) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  const [actionError, setActionError] = useState('');

  const query = useQuery({
    queryKey: [...jamDirectInvitationsKey(accountId), 'detail', id],
    queryFn: ({ signal }) => jamsApi.directInvitationDetail(id, signal),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => jamsApi.acceptDirectInvitation(id),
    onMutate: () => setActionError(''),
    onSuccess: (jam) => {
      cache.setQueryData(jamKey(accountId, jam.id), jam);
      void cache.invalidateQueries({ queryKey: [...jamsKey(accountId), 'list'] });
      void cache.invalidateQueries({ queryKey: jamDirectInvitationsKey(accountId) });
      void cache.invalidateQueries({ queryKey: ['notifications', accountId] });
      if (onJoined) onJoined(jam.id);
      else void query.refetch();
    },
    onError: (err) => {
      setActionError(jamErrorMessage(err, language));
      void query.refetch();
    },
  });

  const decline = useMutation({
    mutationFn: () => jamsApi.declineDirectInvitation(id),
    onMutate: () => setActionError(''),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: jamDirectInvitationsKey(accountId) });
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
      headerTitle={t('directInvitations.jamInvitationTitle')}
      busy={busy}
      onBack={onBack}
      isPending={query.isPending}
      isError={query.isError}
      notFound={notFound}
      onRetry={() => void query.refetch()}
      card={
        data
          ? {
              person: data.creator,
              title: data.title,
              subtitle: t('jams.invitedBy', { value1: data.creator.display_name ?? '—' }),
              extra: (
                <>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('jams.participants', { count: data.participant_count })}
                    {' · '}
                    {data.is_open
                      ? t('jams.openUntil', { value1: jamTime(data.expires_at, language) })
                      : t('jams.ended')}
                  </Text>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('jams.joiningDoesNotStartAWorkout')}
                  </Text>
                </>
              ),
              actionError,
              alreadyAccepted: data.already_joined || data.status === 'accepted',
              openLabel: t('jams.openJam'),
              onOpen: () => (onJoined ? onJoined(data.jam_id) : onBack()),
              closedMessage: !data.is_open ? t('jams.thisJamHasEnded') : undefined,
              declined: data.status === 'declined',
              acceptLabel: t('jams.joinJam'),
              acceptPending: accept.isPending,
              acceptingLabel: t('jams.joining'),
              declinePending: decline.isPending,
              onAccept: () => accept.mutate(),
              onDecline: () => decline.mutate(),
            }
          : null
      }
    />
  );
}
