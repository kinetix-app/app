import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { ui } from '@/features/training/components/ui';
import { personName } from '@/components/InitialAvatar';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { friendsApi, friendsKey } from '../api';
import type { Person, Relationship } from '../schemas';

type Action = 'request' | 'accept' | 'remove';

function actionTitle(action: Action, pending: Action | null, language: 'en' | 'es') {
  if (pending !== action) {
    const labels = {
      request: getTranslation(language)('friends.addFriend'),
      accept: getTranslation(language)('friends.accept'),
      remove: getTranslation(language)('friends.remove'),
    };
    return labels[action];
  }
  const pendingLabels = {
    request: getTranslation(language)('friends.sending'),
    accept: getTranslation(language)('friends.accepting'),
    remove: getTranslation(language)('friends.removing'),
  };
  return pendingLabels[action];
}

function requestCancelTitle(pending: Action | null, language: 'en' | 'es') {
  if (pending !== 'remove') return getTranslation(language)('friends.cancelRequest');
  return getTranslation(language)('friends.cancelling');
}

function declineTitle(pending: Action | null, language: 'en' | 'es') {
  if (pending !== 'remove') return getTranslation(language)('friends.decline');
  return getTranslation(language)('friends.declining');
}

function accessibilityLabel(
  action: 'add' | 'cancel' | 'accept' | 'decline' | 'remove',
  name: string,
  language: 'en' | 'es',
) {
  if (action === 'add') return getTranslation(language)('friends.addAsAFriend', { name });
  if (action === 'cancel')
    return getTranslation(language)('friends.cancelFriendRequestTo', { name });
  if (action === 'accept')
    return getTranslation(language)('friends.acceptFriendRequestFrom', { name });
  if (action === 'decline')
    return getTranslation(language)('friends.declineFriendRequestFrom', { name });
  return getTranslation(language)('friends.removeFromFriends', { name });
}

/** Relationship-aware controls; the shown state always comes from the server. */
export function FriendActions({
  accountId,
  person,
  relationship,
  compact = false,
}: Readonly<{
  accountId: number;
  person: Person;
  relationship: Relationship;
  compact?: boolean;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const cache = useQueryClient();
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const name = personName(person.display_name, language);

  async function run(action: Action) {
    if (pending) return;
    setPending(action);
    setError('');
    try {
      if (action === 'request') await friendsApi.request(person.id);
      else if (action === 'accept') await friendsApi.accept(person.id);
      else await friendsApi.remove(person.id);
      setConfirmRemove(false);
      // Friend lists, requests and the feed (friends-only posts) all depend on this.
      await Promise.all([
        cache.invalidateQueries({ queryKey: friendsKey(accountId) }),
        cache.invalidateQueries({ queryKey: ['feed', accountId, 'posts'] }),
      ]);
    } catch {
      setError(getTranslation(language)('friends.couldNotUpdateThisFriendshipTryAgain'));
    } finally {
      setPending(null);
    }
  }

  if (relationship === 'self') return null;
  const busy = pending !== null;
  return (
    <View style={{ gap: spacing['space-2'] }}>
      <View
        style={
          compact
            ? [ui.row, { flexWrap: 'wrap', justifyContent: 'flex-end' }]
            : { gap: spacing['space-2'] }
        }
      >
        <Controls
          relationship={relationship}
          name={name}
          pending={pending}
          compact={compact}
          onRun={(action) => void run(action)}
          onRemove={() => setConfirmRemove(true)}
        />
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {error}
        </Text>
      ) : null}
      <Modal
        visible={confirmRemove}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!busy) setConfirmRemove(false);
        }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            padding: spacing['space-6'],
            backgroundColor: p.scrim,
          }}
        >
          <View
            accessibilityViewIsModal
            style={[
              ui.card,
              {
                backgroundColor: p['surface-200'],
                borderColor: p.line,
                borderWidth: 1,
                width: '100%',
                maxWidth: 420,
              },
            ]}
          >
            <Text accessibilityRole="alert" style={[ui.heading, { color: p.ink }]}>
              {getTranslation(language)('friends.remove_602068', { name })}
            </Text>
            <Text style={{ color: p['ink-muted'] }}>
              {getTranslation(language)('friends.youWillStopSeeingEachOtherS')}
            </Text>
            {error ? (
              <Text accessibilityRole="alert" style={{ color: p.danger }}>
                {error}
              </Text>
            ) : null}
            <AppAction
              label={getTranslation(language)('friends.cancel')}
              variant="neutral"
              icon="close-outline"
              disabled={busy}
              onPress={() => setConfirmRemove(false)}
            />
            <AppAction
              label={actionTitle('remove', pending, language)}
              variant="danger"
              icon="person-remove-outline"
              disabled={busy}
              onPress={() => void run('remove')}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Controls({
  relationship,
  name,
  pending,
  compact,
  onRun,
  onRemove,
}: Readonly<{
  relationship: Exclude<Relationship, 'self'>;
  name: string;
  pending: Action | null;
  compact: boolean;
  onRun: (action: Action) => void;
  onRemove: () => void;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const busy = pending !== null;
  if (relationship === 'none')
    return (
      <AppAction
        label={actionTitle('request', pending, language)}
        accessibilityLabel={accessibilityLabel('add', name, language)}
        variant="positive"
        icon="person-add-outline"
        compact={compact}
        disabled={busy}
        onPress={() => onRun('request')}
      />
    );
  if (relationship === 'outgoing')
    return (
      <>
        {!compact ? (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {getTranslation(language)('friends.requestSentWaitingFor', { name })}
          </Text>
        ) : null}
        <AppAction
          label={requestCancelTitle(pending, language)}
          accessibilityLabel={accessibilityLabel('cancel', name, language)}
          variant="neutral"
          compact={compact}
          disabled={busy}
          onPress={() => onRun('remove')}
        />
      </>
    );
  if (relationship === 'incoming')
    return (
      <>
        <AppAction
          label={actionTitle('accept', pending, language)}
          accessibilityLabel={accessibilityLabel('accept', name, language)}
          variant="primary"
          compact={compact}
          disabled={busy}
          onPress={() => onRun('accept')}
        />
        <AppAction
          label={declineTitle(pending, language)}
          accessibilityLabel={accessibilityLabel('decline', name, language)}
          variant="neutral"
          compact={compact}
          disabled={busy}
          onPress={() => onRun('remove')}
        />
      </>
    );
  return (
    <>
      {!compact ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {getTranslation(language)('friends.youAreFriends')}
        </Text>
      ) : null}
      <AppAction
        label={getTranslation(language)('friends.removeFriend')}
        accessibilityLabel={accessibilityLabel('remove', name, language)}
        variant="danger"
        compact={compact}
        disabled={busy}
        onPress={onRemove}
      />
    </>
  );
}
