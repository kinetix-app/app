import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Modal, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { ScreenHeader, ScreenHeaderActionSlot } from '@/components/ScreenHeader';
import { TabBar } from '@/components/TabBar';
import { IconButton, Loading, ui } from '@/features/training/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { PersonScreen } from '@/features/friends';
import { TourTarget, useOptionalTour } from '@/features/tour';
import type { ComposeLeagueResult } from '@/features/leagues/schemas';
import { feedApi } from '../api';
import {
  type FeedScope,
  leagueResultOptionsKey,
  prependPost,
  removePost,
  scopedFeedKey,
  updatePost,
  workoutOptionsKey,
} from '../cache';
import type { Post } from '../schemas';
import { PostOptions, type WorkoutActions } from './PostOptions';
import { CommentsScreen } from './CommentsScreen';
import { EditPostScreen } from './EditPostScreen';
import { PostCard } from './PostCard';
import { ShareWorkoutScreen } from './ShareWorkoutScreen';
import { SharedWorkoutDetail } from './SharedWorkoutDetail';

type Panel =
  | { kind: 'feed' }
  | { kind: 'comments'; post: Post }
  | { kind: 'workout'; post: Post }
  | { kind: 'share'; sessionId?: number | null; leagueResult?: ComposeLeagueResult | null }
  | { kind: 'edit'; post: Post }
  | { kind: 'person'; id: number; name: string | null };

type FeedScreenProps = Readonly<{
  accountId: number;
  active?: boolean;
  /** Header control supplied by the shell, e.g. the profile avatar button. */
  profileButton?: React.ReactNode;
  /** Opens the new-post screen with this completed workout selected (e.g. from history). */
  composeSessionId?: number | null;
  /** Opens the new-post screen with a saved league round result or penalty preselected. */
  composeLeagueResult?: ComposeLeagueResult | null;
  onComposeClosed?: () => void;
  onComposerOpenChange?: (open: boolean) => void;
  /** Opens the shell's friends screen. */
  onFindFriends?: () => void;
  workoutActions?: WorkoutActions;
}>;

function resolveFeedView(
  panel: Panel,
  composeSessionId: number | null,
  composeLeagueResult: ComposeLeagueResult | null,
): Panel {
  if (composeLeagueResult !== null) return { kind: 'share', leagueResult: composeLeagueResult };
  if (composeSessionId !== null) return { kind: 'share', sessionId: composeSessionId };
  return panel;
}

export function FeedScreen({
  accountId,
  active = true,
  profileButton,
  composeSessionId = null,
  composeLeagueResult = null,
  onComposeClosed,
  onComposerOpenChange,
  onFindFriends,
  workoutActions,
}: FeedScreenProps) {
  const language = useLanguage();
  const cache = useQueryClient();
  const tour = useOptionalTour();
  const [scope, setScope] = useState<FeedScope>('friends');
  const [panel, setPanel] = useState<Panel>({ kind: 'feed' });
  const [liking, setLiking] = useState<ReadonlySet<number>>(new Set());
  const [likeErrors, setLikeErrors] = useState<ReadonlySet<number>>(new Set());
  const [options, setOptions] = useState<Post | null>(null);
  const [deleting, setDeleting] = useState<Post | null>(null);
  const feed = useInfiniteQuery({
    queryKey: scopedFeedKey(accountId, scope),
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) => feedApi.posts(pageParam, signal, scope),
    getNextPageParam: (page) => page.next_before_id ?? undefined,
  });
  const posts = feed.data?.pages.flatMap((page) => page.items) ?? [];
  const hasEmptyFriendsCta = Boolean(feed.data) && posts.length === 0 && scope === 'friends';
  useEffect(() => {
    tour?.setFeedHasFindFriendsButton(hasEmptyFriendsCta);
  }, [tour, hasEmptyFriendsCta]);
  // Ensure the tour's Find friends step starts on the Friends scope when empty.
  const [lastTourStage, setLastTourStage] = useState(tour?.stage);
  if (tour?.stage !== lastTourStage) {
    setLastTourStage(tour?.stage);
    if (tour?.stage === 'step-friends' && scope !== 'friends') {
      setScope('friends');
    }
  }
  // A share request from the shell takes over until the composer closes.
  const view = resolveFeedView(panel, composeSessionId, composeLeagueResult);
  const hidesBottomBar = view.kind !== 'feed';
  useEffect(() => {
    onComposerOpenChange?.(hidesBottomBar);
  }, [hidesBottomBar, onComposerOpenChange]);
  const closePanel = useCallback(() => {
    setPanel({ kind: 'feed' });
    onComposeClosed?.();
  }, [onComposeClosed]);
  const onBack = useCallback(() => {
    closePanel();
    return true;
  }, [closePanel]);
  // The composer and the editor handle back themselves to protect unsaved text.
  useHardwareBack(onBack, active && !['feed', 'share', 'edit'].includes(view.kind) && !deleting);

  async function toggleLike(post: Post) {
    if (liking.has(post.id)) return;
    setLiking((current) => new Set(current).add(post.id));
    setLikeErrors((current) => without(current, post.id));
    try {
      const result = await feedApi.like(post.id, !post.liked_by_me);
      const applyLike = (item: Post) => ({
        ...item,
        liked_by_me: result.liked,
        like_count: result.like_count,
      });
      updatePost(cache, accountId, post.id, applyLike);
      cache.setQueryData<Post>(['feed', accountId, 'post', post.id], (item) =>
        item ? applyLike(item) : item,
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) removePost(cache, accountId, post.id);
      else setLikeErrors((current) => new Set(current).add(post.id));
    } finally {
      setLiking((current) => without(current, post.id));
    }
  }

  return (
    <View style={ui.screen}>
      <FeedList
        accountId={accountId}
        profileButton={profileButton}
        scope={scope}
        onScopeChange={setScope}
        posts={feed.data?.pages.flatMap((page) => page.items) ?? []}
        hasData={Boolean(feed.data)}
        pending={feed.isPending}
        error={feed.isError && !feed.data ? feed.error : null}
        refetching={feed.isRefetching && !feed.isFetchingNextPage}
        fetchingNextPage={feed.isFetchingNextPage}
        nextPageError={feed.isFetchNextPageError}
        hasNextPage={feed.hasNextPage}
        fetching={feed.isFetching}
        liking={liking}
        likeErrors={likeErrors}
        optionsOrDeleting={Boolean(options || deleting)}
        visible={view.kind === 'feed'}
        onCreate={() => setPanel({ kind: 'share' })}
        onFindFriends={onFindFriends}
        onLike={(post) => void toggleLike(post)}
        onComments={(post) => setPanel({ kind: 'comments', post })}
        onWorkout={(post) => setPanel({ kind: 'workout', post })}
        onOptions={setOptions}
        onAuthor={(post) =>
          setPanel({ kind: 'person', id: post.author.id, name: post.author.display_name })
        }
        onRefresh={() => void feed.refetch()}
        onRetry={() => void feed.refetch()}
        onNextPage={() => void feed.fetchNextPage({ cancelRefetch: false })}
      />
      {view.kind === 'person' ? (
        <PersonScreen
          accountId={accountId}
          personId={view.id}
          fallbackName={view.name}
          onBack={closePanel}
          backLabel={getTranslation(language)('feed.backToFeed')}
        />
      ) : null}
      {view.kind === 'comments' ? (
        <CommentsScreen
          accountId={accountId}
          postId={view.post.id}
          likePending={liking.has(view.post.id)}
          likeError={likeErrors.has(view.post.id)}
          onLike={(post) => void toggleLike(post)}
          onOptions={setOptions}
          onAuthor={(post) =>
            setPanel({ kind: 'person', id: post.author.id, name: post.author.display_name })
          }
          onWorkout={(post) => setPanel({ kind: 'workout', post })}
          onBack={closePanel}
        />
      ) : null}
      {view.kind === 'workout' ? (
        <SharedWorkoutDetail accountId={accountId} post={view.post} onBack={closePanel} />
      ) : null}
      {view.kind === 'share' ? (
        <ShareWorkoutScreen
          key={shareComposerKey(view.sessionId, view.leagueResult)}
          accountId={accountId}
          initialSessionId={view.sessionId}
          initialLeagueResult={view.leagueResult}
          active={active}
          onClose={closePanel}
          onShared={(post) => {
            prependPost(cache, accountId, post);
            if (post.workout)
              void cache.invalidateQueries({ queryKey: workoutOptionsKey(accountId) });
            if (post.league_result) {
              void cache.invalidateQueries({ queryKey: leagueResultOptionsKey(accountId) });
              void cache.invalidateQueries({ queryKey: ['leagues', accountId] });
            }
            if (!feed.data) void feed.refetch();
            closePanel();
          }}
        />
      ) : null}
      {view.kind === 'edit' ? (
        <EditPostScreen
          key={`edit-${view.post.id}`}
          post={view.post}
          active={active}
          onClose={closePanel}
          onSaved={(post) => {
            updatePost(cache, accountId, post.id, () => post);
            closePanel();
          }}
          onGone={(post) => {
            removePost(cache, accountId, post.id);
            closePanel();
          }}
        />
      ) : null}
      {options ? (
        <PostOptions
          key={options.id}
          post={options}
          workoutActions={workoutActions}
          onClose={() => setOptions(null)}
          onEdit={(post) => {
            setOptions(null);
            setPanel({ kind: 'edit', post });
          }}
          onDelete={(post) => {
            setOptions(null);
            setDeleting(post);
          }}
        />
      ) : null}
      <DeleteConfirmation
        post={deleting}
        onCancel={() => setDeleting(null)}
        onDeleted={(post) => {
          removePost(cache, accountId, post.id);
          if (post.workout)
            void cache.invalidateQueries({ queryKey: workoutOptionsKey(accountId) });
          if (post.league_result) {
            void cache.invalidateQueries({ queryKey: leagueResultOptionsKey(accountId) });
            void cache.invalidateQueries({ queryKey: ['leagues', accountId] });
          }
          if (view.kind === 'comments' && view.post.id === post.id) setPanel({ kind: 'feed' });
          setDeleting(null);
        }}
      />
    </View>
  );
}

function FeedList({
  accountId,
  profileButton,
  scope,
  onScopeChange,
  posts,
  hasData,
  pending,
  error,
  refetching,
  fetchingNextPage,
  nextPageError,
  hasNextPage,
  fetching,
  liking,
  likeErrors,
  optionsOrDeleting,
  visible,
  onCreate,
  onFindFriends,
  onLike,
  onComments,
  onWorkout,
  onOptions,
  onAuthor,
  onRefresh,
  onRetry,
  onNextPage,
}: Readonly<{
  accountId: number;
  profileButton?: React.ReactNode;
  scope: FeedScope;
  onScopeChange: (scope: FeedScope) => void;
  posts: Post[];
  hasData: boolean;
  pending: boolean;
  error: Error | null;
  refetching: boolean;
  fetchingNextPage: boolean;
  nextPageError: boolean;
  hasNextPage: boolean;
  fetching: boolean;
  liking: ReadonlySet<number>;
  likeErrors: ReadonlySet<number>;
  optionsOrDeleting: boolean;
  visible: boolean;
  onCreate: () => void;
  onFindFriends?: () => void;
  onLike: (post: Post) => void;
  onComments: (post: Post) => void;
  onWorkout: (post: Post) => void;
  onOptions: (post: Post) => void;
  onAuthor: (post: Post) => void;
  onRefresh: () => void;
  onRetry: () => void;
  onNextPage: () => void;
}>) {
  const language = useLanguage();
  const p = usePalette();
  let footer: React.ReactElement | null = null;
  if (fetchingNextPage) footer = <Loading />;
  else if (nextPageError) footer = <FeedPageError language={language} onRetry={onNextPage} />;
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[ui.screen, { backgroundColor: p['surface-100'], display: visible ? 'flex' : 'none' }]}
      aria-hidden={!visible || optionsOrDeleting}
      accessibilityElementsHidden={!visible || optionsOrDeleting}
      importantForAccessibility={!visible || optionsOrDeleting ? 'no-hide-descendants' : 'auto'}
    >
      <View style={[styles.stickyHeader, { backgroundColor: p['surface-100'] }]}>
        <FeedHeader
          language={language}
          profileButton={profileButton}
          scope={scope}
          onScopeChange={onScopeChange}
          onCreate={onCreate}
        />
      </View>
      <FlatList
        style={styles.list}
        contentContainerStyle={[
          ui.content,
          { paddingTop: spacing['space-4'] },
          posts.length === 0 && hasData && !pending && !error && styles.emptyListContent,
        ]}
        data={posts}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={
          pending || error ? (
            <FeedStatus language={language} pending={pending} error={error} onRetry={onRetry} />
          ) : undefined
        }
        ListEmptyComponent={
          hasData ? (
            <FeedEmpty scope={scope} onFindFriends={onFindFriends} onCreate={onCreate} />
          ) : undefined
        }
        renderItem={({ item }) => (
          <PostCard
            accountId={accountId}
            post={item}
            likePending={liking.has(item.id)}
            likeError={likeErrors.has(item.id)}
            onLike={() => onLike(item)}
            onComments={() => onComments(item)}
            onSeeMore={() => onComments(item)}
            onOptions={() => onOptions(item)}
            onAuthor={() => onAuthor(item)}
            onWorkout={() => onWorkout(item)}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refetching}
            onRefresh={onRefresh}
            tintColor={p.brand}
            colors={[p.brand]}
          />
        }
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (hasNextPage && !fetching && !nextPageError) onNextPage();
        }}
        ListFooterComponent={footer ?? undefined}
      />
    </SafeAreaView>
  );
}

function FeedHeader({
  language,
  profileButton,
  scope,
  onScopeChange,
  onCreate,
}: Readonly<{
  language: 'en' | 'es';
  profileButton?: React.ReactNode;
  scope: FeedScope;
  onScopeChange: (scope: FeedScope) => void;
  onCreate: () => void;
}>) {
  const p = usePalette();
  const t = getTranslation(language);
  return (
    <View style={ui.gap}>
      <ScreenHeader title={t('navigation.home')}>
        <View style={ui.row}>
          <IconButton
            icon={<Ionicons name="create-outline" size={24} color={p.ink} />}
            label={t('feed.newPost')}
            bare
            onPress={onCreate}
          />
          <ScreenHeaderActionSlot />
          {profileButton}
        </View>
      </ScreenHeader>
      <TabBar
        accessibilityLabel={t('feed.scopeLabel')}
        value={scope}
        onChange={onScopeChange}
        options={[
          { value: 'friends', label: t('feed.scopeFriends') },
          { value: 'everyone', label: t('feed.scopeEveryone') },
        ]}
      />
    </View>
  );
}

function FeedStatus({
  language,
  pending,
  error,
  onRetry,
}: Readonly<{
  language: 'en' | 'es';
  pending: boolean;
  error: Error | null;
  onRetry: () => void;
}>) {
  const p = usePalette();
  return (
    <View style={ui.gap}>
      {pending ? <Loading /> : null}
      {error ? (
        <View style={ui.gap}>
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            {feedErrorMessage(error, language)}
          </Text>
          <AppAction
            label={getTranslation(language)('feed.retry')}
            variant="neutral"
            onPress={onRetry}
          />
        </View>
      ) : null}
    </View>
  );
}

function FeedPageError({
  language,
  onRetry,
}: Readonly<{ language: 'en' | 'es'; onRetry: () => void }>) {
  const p = usePalette();
  return (
    <View style={ui.gap}>
      <Text accessibilityRole="alert" style={{ color: p.danger }}>
        {getTranslation(language)('feed.couldNotLoadMorePostsYourFeed')}
      </Text>
      <AppAction
        label={getTranslation(language)('feed.retry')}
        variant="neutral"
        onPress={onRetry}
      />
    </View>
  );
}

function FeedEmpty({
  scope,
  onFindFriends,
  onCreate,
}: Readonly<{ scope: FeedScope; onFindFriends?: () => void; onCreate: () => void }>) {
  const language = useLanguage();
  const p = usePalette();
  const t = getTranslation(language);
  const tour = useOptionalTour();
  const body =
    scope === 'everyone'
      ? language === 'es'
        ? 'Todavía no hay publicaciones públicas. Comparte algo público para empezar.'
        : 'There are no public posts yet. Share something public to get started.'
      : t('feed.yourFeedShowsPostsFromYouAnd');
  return (
    <View style={[ui.gap, styles.empty]}>
      <Text style={[textStyles['title-md'], { color: p.ink }]}>{t('feed.noPostsYet')}</Text>
      <Text style={[textStyles.body, { color: p['ink-muted'], textAlign: 'center' }]}>{body}</Text>
      <View style={styles.emptyActions}>
        {scope === 'friends' ? (
          <TourTarget id="friends">
            <AppAction
              label={t('feed.findFriends')}
              variant="positive"
              icon="person-add-outline"
              compact
              onPress={() => {
                if (tour?.handleTargetPress('friends')) return;
                onFindFriends?.();
              }}
            />
          </TourTarget>
        ) : null}
        <AppAction
          label={t('feed.createAPost')}
          variant="neutral"
          icon="add-outline"
          compact
          onPress={onCreate}
        />
      </View>
    </View>
  );
}

function DeleteConfirmation({
  post,
  onCancel,
  onDeleted,
}: Readonly<{ post: Post | null; onCancel: () => void; onDeleted: (post: Post) => void }>) {
  const language = useLanguage();
  const p = usePalette();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  function cancel() {
    if (pending) return;
    setError('');
    onCancel();
  }
  async function confirm() {
    if (!post || pending) return;
    setPending(true);
    setError('');
    try {
      await feedApi.remove(post.id);
      onDeleted(post);
    } catch (error_) {
      if (error_ instanceof ApiError && error_.status === 404) onDeleted(post);
      else setError(getTranslation(language)('feed.couldNotDeleteThePostTryAgain'));
    } finally {
      setPending(false);
    }
  }
  let confirmTitle: string;
  if (pending) confirmTitle = getTranslation(language)('feed.deleting');
  else confirmTitle = getTranslation(language)('feed.delete');
  return (
    <Modal visible={post !== null} transparent animationType="fade" onRequestClose={cancel}>
      <View style={[styles.scrim, { backgroundColor: p.scrim }]}>
        <View
          accessibilityViewIsModal
          style={[ui.card, { backgroundColor: p['surface-200'], width: '100%', maxWidth: 420 }]}
        >
          <Text accessibilityRole="alert" style={[ui.heading, { color: p.ink }]}>
            {getTranslation(language)('feed.deleteThisPost')}
          </Text>
          <Text style={{ color: p['ink-muted'] }}>
            {getTranslation(language)('feed.itsPhotosLikesAndCommentsAreRemoved')}
          </Text>
          {error ? (
            <Text accessibilityRole="alert" style={{ color: p.danger }}>
              {error}
            </Text>
          ) : null}
          <AppAction
            label={getTranslation(language)('feed.cancel')}
            variant="neutral"
            disabled={pending}
            onPress={cancel}
          />
          <AppAction
            label={confirmTitle}
            variant="danger"
            disabled={pending}
            onPress={() => {
              void confirm();
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

function shareComposerKey(sessionId?: number | null, leagueResult?: ComposeLeagueResult | null) {
  const leaguePart = leagueResult ? `${leagueResult.resultId}-${leagueResult.mode}` : 'new';
  return `share-${sessionId ?? 'none'}-${leaguePart}`;
}

function without(values: ReadonlySet<number>, value: number) {
  const next = new Set(values);
  next.delete(value);
  return next;
}

function feedErrorMessage(error: unknown, language: 'en' | 'es') {
  if (error instanceof ApiError && [401, 403].includes(error.status))
    return getTranslation(language)('feed.yourAccountCannotLoadTheFeedSign');
  return getTranslation(language)('feed.couldNotLoadYourFeedCheckYour');
}

const styles = StyleSheet.create({
  stickyHeader: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: spacing['space-4'],
    paddingTop: spacing['space-8'],
  },
  list: { flex: 1 },
  emptyListContent: { flexGrow: 1, justifyContent: 'center' },
  empty: {
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: 320,
    paddingVertical: spacing['space-8'],
  },
  emptyActions: {
    width: '100%',
    maxWidth: 240,
    alignSelf: 'center',
    gap: spacing['space-2'],
    marginTop: spacing['space-2'],
  },
  scrim: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing['space-6'] },
});
