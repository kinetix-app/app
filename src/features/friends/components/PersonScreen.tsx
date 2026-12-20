import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { personName } from '@/components/InitialAvatar';
import { PageHeader } from '@/components/PageHeader';
import { Loading, ui } from '@/features/training/components/ui';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { friendsApi, friendsKey } from '../api';
import { FriendActions } from './FriendActions';
import { PersonAvatar } from './PersonAvatar';

function friendCountLabel(count: number, language: 'en' | 'es') {
  if (count === 1) return getTranslation(language)('friends.text1Friend');
  return `${count} ${getTranslation(language)('friends.friends_779a51')}`;
}

function profileError(missing: boolean, language: 'en' | 'es') {
  if (missing) return getTranslation(language)('friends.thisPersonIsNoLongerAvailable');
  return getTranslation(language)('friends.couldNotLoadThisProfile');
}

function PersonLoadError({
  missing,
  language,
  onRetry,
}: Readonly<{ missing: boolean; language: 'en' | 'es'; onRetry: () => void }>) {
  const p = usePalette();
  return (
    <View style={ui.gap}>
      <Text accessibilityRole="alert" style={{ color: p.danger }}>
        {profileError(missing, language)}
      </Text>
      {!missing ? (
        <AppAction
          label={getTranslation(language)('friends.retry')}
          variant="neutral"
          compact
          onPress={onRetry}
        />
      ) : null}
    </View>
  );
}

/** Another person's card, opened from the feed or a friend list. */
export function PersonScreen({
  accountId,
  personId,
  fallbackName,
  onBack,
  backLabel,
}: Readonly<{
  accountId: number;
  personId: number;
  fallbackName?: string | null;
  onBack: () => void;
  backLabel?: string;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const person = useQuery({
    queryKey: [...friendsKey(accountId), 'person', personId],
    queryFn: ({ signal }) => friendsApi.person(personId, signal),
  });
  const name = personName(person.data?.display_name ?? fallbackName ?? null, language);
  const missing = person.error instanceof ApiError && person.error.status === 404;
  const friendCount = person.data ? friendCountLabel(person.data.friend_count, language) : null;
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={getTranslation(language)('friends.profile')}
        onBack={onBack}
        backLabel={backLabel ?? getTranslation(language)('friends.back')}
        navigationLabel={getTranslation(language)('friends.back')}
      />
      <ScrollView contentContainerStyle={ui.content}>
        <View style={{ alignItems: 'center', gap: spacing['space-2'] }}>
          <PersonAvatar
            accountId={accountId}
            person={person.data ?? { id: personId, display_name: fallbackName ?? null }}
            size={88}
          />
          <Text style={[textStyles['title-lg'], { color: p.ink, textAlign: 'center' }]}>
            {name}
          </Text>
          {person.data ? (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{friendCount}</Text>
          ) : null}
        </View>
        {person.isPending ? <Loading /> : null}
        {person.isError ? (
          <PersonLoadError
            missing={missing}
            language={language}
            onRetry={() => void person.refetch()}
          />
        ) : null}
        {person.data?.relationship === 'self' ? (
          <Text style={[textStyles.body, { color: p['ink-muted'], textAlign: 'center' }]}>
            {getTranslation(language)('friends.thisIsYou')}
          </Text>
        ) : null}
        {person.data && person.data.relationship !== 'self' ? (
          <FriendActions
            accountId={accountId}
            person={person.data}
            relationship={person.data.relationship}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
