import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { personName } from '@/components/InitialAvatar';
import { PageHeader } from '@/components/PageHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TabBar, type TabOption } from '@/components/TabBar';
import { TextField } from '@/components/TextField';
import { Loading, ui } from '@/features/training/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { friendsApi, friendsKey, requestsKey } from '../api';
import type { Person } from '../schemas';
import { FriendActions } from './FriendActions';
import { PersonAvatar } from './PersonAvatar';
import { PersonScreen } from './PersonScreen';

type Tab = 'friends' | 'requests' | 'find';

export function FriendsScreen({
  accountId,
  onClose,
  active = true,
  initialTab = 'friends',
}: Readonly<{ accountId: number; onClose: () => void; active?: boolean; initialTab?: Tab }>) {
  const language = useLanguage();
  const p = usePalette();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [person, setPerson] = useState<Person | null>(null);
  const requests = useQuery({
    queryKey: requestsKey(accountId),
    queryFn: ({ signal }) => friendsApi.requests(signal),
  });
  const back = useCallback(() => {
    if (person) setPerson(null);
    else onClose();
    return true;
  }, [person, onClose]);
  useHardwareBack(back, active);
  if (person)
    return (
      <PersonScreen
        accountId={accountId}
        personId={person.id}
        fallbackName={person.display_name}
        onBack={() => setPerson(null)}
        backLabel={getTranslation(language)('friends.backToFriends')}
      />
    );
  const incoming = requests.data?.incoming.length ?? 0;
  let requestLabel = getTranslation(language)('friends.requests');
  if (incoming > 0) requestLabel = `${requestLabel} (${incoming})`;
  const tabs: TabOption<Tab>[] = [
    { value: 'friends', label: getTranslation(language)('friends.friends') },
    { value: 'requests', label: requestLabel },
    { value: 'find', label: getTranslation(language)('friends.find') },
  ];
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={getTranslation(language)('friends.friends')}
        onBack={onClose}
        backLabel={getTranslation(language)('friends.backToProfile')}
        navigationLabel={getTranslation(language)('friends.profile')}
      />
      <View style={styles.tabContainer}>
        <TabBar options={tabs} value={tab} onChange={setTab} />
      </View>
      {tab === 'friends' ? (
        <FriendList accountId={accountId} onOpen={setPerson} onFind={() => setTab('find')} />
      ) : null}
      {tab === 'requests' ? (
        <RequestList accountId={accountId} query={requests} onOpen={setPerson} />
      ) : null}
      {tab === 'find' ? <FindPeople accountId={accountId} onOpen={setPerson} /> : null}
    </SafeAreaView>
  );
}

function PersonRow({
  accountId,
  person,
  detail,
  onOpen,
  children,
}: React.PropsWithChildren<{
  accountId: number;
  person: Person;
  detail?: string;
  onOpen: (person: Person) => void;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const name = personName(person.display_name, language);
  return (
    <SurfaceCard style={styles.personCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={getTranslation(language)('friends.openSProfile', { name })}
        onPress={() => onOpen(person)}
        style={({ pressed }) => [
          ui.row,
          { minHeight: sizes['tap-min'], opacity: pressed ? 0.65 : 1 },
        ]}
      >
        <PersonAvatar accountId={accountId} person={person} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[textStyles['title-md'], { color: p.ink }]}>
            {name}
          </Text>
          {detail ? (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{detail}</Text>
          ) : null}
        </View>
      </Pressable>
      {children}
    </SurfaceCard>
  );
}

function FriendList({
  accountId,
  onOpen,
  onFind,
}: Readonly<{ accountId: number; onOpen: (person: Person) => void; onFind: () => void }>) {
  const language = useLanguage();
  const p = usePalette();
  const list = useInfiniteQuery({
    queryKey: [...friendsKey(accountId), 'list'],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => friendsApi.friends(pageParam, signal),
    getNextPageParam: (page) =>
      page.items.length === page.limit ? page.offset + page.limit : undefined,
  });
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <FlatList
      contentContainerStyle={ui.content}
      data={items}
      keyExtractor={(item) => String(item.user.id)}
      ListHeaderComponent={
        <>
          {list.isPending ? <Loading /> : null}
          {list.isError ? (
            <Retry
              text={getTranslation(language)('friends.couldNotLoadYourFriends')}
              onRetry={() => void list.refetch()}
            />
          ) : null}
        </>
      }
      ListEmptyComponent={
        (list.data ? (
          <SurfaceCard style={styles.emptyCard}>
            <Text style={[textStyles['title-md'], { color: p.ink }]}>
              {getTranslation(language)('friends.noFriendsYet')}
            </Text>
            <Text style={{ color: p['ink-muted'], textAlign: 'center' }}>
              {getTranslation(language)('friends.findPeopleByNameOrAddSomeone')}
            </Text>
            <AppAction
              label={getTranslation(language)('friends.findFriends')}
              variant="positive"
              icon="search"
              onPress={onFind}
            />
          </SurfaceCard>
        ) : null) ?? undefined
      }
      renderItem={({ item }) => (
        <PersonRow
          accountId={accountId}
          person={item.user}
          detail={`${getTranslation(language)('friends.friendsSince')} ${new Date(item.since).toLocaleDateString(language)}`}
          onOpen={onOpen}
        />
      )}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetching) void list.fetchNextPage({ cancelRefetch: false });
      }}
      ListFooterComponent={(list.isFetchingNextPage ? <Loading /> : null) ?? undefined}
    />
  );
}

function RequestList({
  accountId,
  query,
  onOpen,
}: Readonly<{
  accountId: number;
  query: ReturnType<typeof useQuery<Awaited<ReturnType<typeof friendsApi.requests>>>>;
  onOpen: (person: Person) => void;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const data = query.data;
  const sections = [
    ...(data?.incoming.map((item) => ({ ...item, kind: 'incoming' as const })) ?? []),
    ...(data?.outgoing.map((item) => ({ ...item, kind: 'outgoing' as const })) ?? []),
  ];
  return (
    <FlatList
      contentContainerStyle={ui.content}
      data={sections}
      keyExtractor={(item) => `${item.kind}-${item.user.id}`}
      ListHeaderComponent={
        <>
          {query.isPending ? <Loading /> : null}
          {query.isError ? (
            <Retry
              text={getTranslation(language)('friends.couldNotLoadFriendRequests')}
              onRetry={() => void query.refetch()}
            />
          ) : null}
        </>
      }
      ListEmptyComponent={
        (data ? (
          <Text style={{ color: p['ink-muted'] }}>
            {getTranslation(language)('friends.noPendingFriendRequests')}
          </Text>
        ) : null) ?? undefined
      }
      renderItem={({ item }) => (
        <PersonRow
          accountId={accountId}
          person={item.user}
          detail={requestDetail(item.kind, language)}
          onOpen={onOpen}
        >
          <FriendActions
            accountId={accountId}
            person={item.user}
            relationship={item.kind}
            compact
          />
        </PersonRow>
      )}
    />
  );
}

function requestDetail(kind: 'incoming' | 'outgoing', language: 'en' | 'es') {
  if (kind === 'incoming') return getTranslation(language)('friends.wantsToBeYourFriend');
  return getTranslation(language)('friends.requestSent');
}

function FindPeople({
  accountId,
  onOpen,
}: Readonly<{ accountId: number; onOpen: (person: Person) => void }>) {
  const language = useLanguage();
  const p = usePalette();
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const ready = term.length >= 2;
  const results = useQuery({
    queryKey: [...friendsKey(accountId), 'search', term],
    queryFn: ({ signal }) => friendsApi.search(term, signal),
    enabled: ready,
  });
  return (
    <FlatList
      contentContainerStyle={ui.content}
      keyboardShouldPersistTaps="handled"
      data={ready ? (results.data?.items ?? []) : []}
      keyExtractor={(item) => String(item.id)}
      ListHeaderComponent={
        <View style={ui.gap}>
          <TextField
            accessibilityLabel={getTranslation(language)('friends.searchPeopleByName')}
            placeholder={getTranslation(language)('friends.searchByName')}
            value={text}
            onChangeText={setText}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="search"
          />
          {!ready ? (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {getTranslation(language)('friends.typeAtLeast2LettersOfA')}
            </Text>
          ) : null}
          {ready && results.isPending ? <Loading /> : null}
          {results.isError ? (
            <Retry
              text={getTranslation(language)('friends.couldNotSearchRightNow')}
              onRetry={() => void results.refetch()}
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        (ready && results.data ? (
          <Text style={{ color: p['ink-muted'] }}>
            {getTranslation(language)('friends.noOneFoundWithThatName')}
          </Text>
        ) : null) ?? undefined
      }
      renderItem={({ item }) => (
        <PersonRow accountId={accountId} person={item} onOpen={onOpen}>
          <FriendActions
            accountId={accountId}
            person={item}
            relationship={item.relationship}
            compact
          />
        </PersonRow>
      )}
    />
  );
}

function Retry({ text, onRetry }: Readonly<{ text: string; onRetry: () => void }>) {
  const language = useLanguage();
  const p = usePalette();
  return (
    <View style={ui.gap}>
      <Text accessibilityRole="alert" style={{ color: p.danger }}>
        {text}
      </Text>
      <AppAction
        label={getTranslation(language)('friends.retry')}
        variant="neutral"
        compact
        onPress={onRetry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabContainer: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: spacing['space-4'],
    paddingTop: spacing['space-2'],
  },
  personCard: {
    gap: spacing['space-3'],
  },
  emptyCard: {
    alignItems: 'center',
    gap: spacing['space-3'],
  },
});
