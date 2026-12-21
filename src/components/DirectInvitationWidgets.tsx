import React from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PersonAvatar } from '@/features/friends';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

export type InvitableFriendPerson = Readonly<{
  id: number;
  display_name: string | null;
  has_picture: boolean;
}>;

export type InvitableFriendItem = Readonly<{
  user: InvitableFriendPerson;
  pending_invitation: boolean;
}>;

export type IncomingInvitationItem = Readonly<{
  id: number;
  title: string;
  subtitle: string;
  person: InvitableFriendPerson;
}>;

export function InviteFriendsDialog({
  accountId,
  open,
  onClose,
  isPending,
  isError,
  data,
  onRetry,
  invitingId,
  sendError,
  onInvite,
}: Readonly<{
  accountId: number;
  open: boolean;
  onClose: () => void;
  isPending: boolean;
  isError: boolean;
  data: readonly InvitableFriendItem[] | undefined;
  onRetry: () => void;
  invitingId: number | null;
  sendError: string;
  onInvite: (userId: number) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();

  if (!open) return null;

  const renderBody = () => {
    if (isPending) return <ActivityIndicator color={p.brand} />;
    if (isError) {
      return (
        <View style={{ gap: spacing['space-3'] }}>
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {t('directInvitations.couldNotLoadFriends')}
          </Text>
          <AppAction compact label={t('directInvitations.retry')} onPress={onRetry} />
        </View>
      );
    }
    if (!data?.length) {
      return (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {t('directInvitations.noFriendsAvailable')}
        </Text>
      );
    }
    return (
      <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: spacing['space-2'] }}>
        {data.map((item) => {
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
                  label={sending ? t('directInvitations.inviting') : t('directInvitations.invite')}
                  onPress={() => onInvite(item.user.id)}
                />
              )}
            </View>
          );
        })}
      </ScrollView>
    );
  };

  return (
    <AppDialog
      title={t('directInvitations.inviteFriends')}
      closeLabel={t('directInvitations.close')}
      busy={invitingId !== null}
      onClose={onClose}
    >
      <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
        {t('directInvitations.inviteFriendsSubtitle')}
      </Text>
      {sendError ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {sendError}
        </Text>
      ) : null}
      {renderBody()}
    </AppDialog>
  );
}

export function IncomingInvitationCards({
  accountId,
  heading,
  error,
  items,
  busyId,
  acceptPending,
  declinePending,
  acceptLabel,
  acceptingLabel,
  onAccept,
  onDecline,
}: Readonly<{
  accountId: number;
  heading: string;
  error: string;
  items: readonly IncomingInvitationItem[];
  busyId: number | null;
  acceptPending: boolean;
  declinePending: boolean;
  acceptLabel: string;
  acceptingLabel: string;
  onAccept: (id: number) => void;
  onDecline: (id: number) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();

  if (!items.length) return null;

  return (
    <View style={{ gap: spacing['space-3'] }}>
      <Text style={[textStyles.label, { color: p['ink-muted'] }]}>{heading}</Text>
      {error ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {error}
        </Text>
      ) : null}
      {items.map((item) => {
        const busy = busyId === item.id;
        return (
          <SurfaceCard key={item.id}>
            <View style={{ gap: spacing['space-3'] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] }}>
                <PersonAvatar accountId={accountId} person={item.person} size={40} />
                <View style={{ flex: 1, gap: spacing['space-1'] }}>
                  <Text style={[textStyles['title-md'], { color: p.ink }]}>{item.title}</Text>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {item.subtitle}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: spacing['space-2'], flexWrap: 'wrap' }}>
                <AppAction
                  compact
                  variant="primary"
                  disabled={busyId !== null}
                  label={busy && acceptPending ? acceptingLabel : acceptLabel}
                  onPress={() => onAccept(item.id)}
                />
                <AppAction
                  compact
                  disabled={busyId !== null}
                  label={
                    busy && declinePending
                      ? t('directInvitations.declining')
                      : t('directInvitations.decline')
                  }
                  onPress={() => onDecline(item.id)}
                />
              </View>
            </View>
          </SurfaceCard>
        );
      })}
    </View>
  );
}
