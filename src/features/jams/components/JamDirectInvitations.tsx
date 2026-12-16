import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { IconButton } from '@/components/IconButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PersonAvatar } from '@/features/friends';
import { Button } from '@/features/training/components/ui';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import {
  jamKey,
  jamsApi,
  jamsKey,
  jamDirectInvitationsKey,
  jamInvitableFriendsKey,
} from '../api';
import type { JamInvitableFriend } from '../schemas';
import { jamErrorMessage, jamTime } from './JamScreen';

export function InviteFriendsToJam({
  accountId,
  jamId,
}: Readonly<{ accountId: number; jamId: number }>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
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
              contentContainerStyle={{ gap: spacing['space-3'] }}
            >
              {friends.data.map((item) => {
                const displayName = item.user.display_name ?? '—';
                const sending = invitingId === item.user.id;
                return (
                  <View
                    key={item.user.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing['space-3'],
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

export function IncomingJamInvitations({
  accountId,
  onJoined,
}: Readonly<{ accountId: number; onJoined: (jamId: number) => void }>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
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

  if (!incoming.data?.length) return null;

  return (
    <View style={{ gap: spacing['space-3'] }}>
      <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
        {t('directInvitations.pendingJamInvitations')}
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
                <PersonAvatar accountId={accountId} person={item.creator} size={40} />
                <View style={{ flex: 1, gap: spacing['space-1'] }}>
                  <Text style={[textStyles['title-md'], { color: p.ink }]}>{item.title}</Text>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('jams.invitedBy', { value1: item.creator.display_name ?? '—' })}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: spacing['space-2'], flexWrap: 'wrap' }}>
                <AppAction
                  compact
                  variant="primary"
                  disabled={busyId !== null}
                  label={busy && accept.isPending ? t('jams.joining') : t('jams.joinJam')}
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
    <View style={{ flex: 1, padding: spacing['space-4'], gap: spacing['space-4'] }}>
      <ScreenHeader
        title={t('directInvitations.jamInvitationTitle')}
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
              <PersonAvatar accountId={accountId} person={data.creator} size={48} />
              <View style={{ flex: 1, gap: spacing['space-1'] }}>
                <Text style={[textStyles['title-md'], { color: p.ink }]}>{data.title}</Text>
                <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                  {t('jams.invitedBy', { value1: data.creator.display_name ?? '—' })}
                </Text>
              </View>
            </View>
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
            {actionError ? (
              <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
                {actionError}
              </Text>
            ) : null}
            {data.already_joined || data.status === 'accepted' ? (
              <AppAction
                variant="primary"
                label={t('jams.openJam')}
                onPress={() => (onJoined ? onJoined(data.jam_id) : onBack())}
              />
            ) : !data.is_open ? (
              <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
                {t('jams.thisJamHasEnded')}
              </Text>
            ) : data.status === 'declined' ? (
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                {t('directInvitations.declined')}
              </Text>
            ) : (
              <View style={{ flexDirection: 'row', gap: spacing['space-3'], flexWrap: 'wrap' }}>
                <AppAction
                  variant="primary"
                  disabled={busy}
                  label={accept.isPending ? t('jams.joining') : t('jams.joinJam')}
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
