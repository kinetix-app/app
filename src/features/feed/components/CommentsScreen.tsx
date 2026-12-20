import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { PersonAvatar } from '@/features/friends/components/PersonAvatar';
import { TextField } from '@/components/TextField';
import { IconButton, Loading, ui } from '@/features/training/components/ui';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { ApiError } from '@/services/apiClient';
import { PostCard } from './PostCard';
import { feedApi } from '../api';
import { commentsKey, removePost, updatePost } from '../cache';
import { authorName, relativeTime } from '../format';
import { MAX_COMMENT_TEXT, type Comment, type CommentPage, type Post } from '../schemas';

type Comments = InfiniteData<CommentPage, number | null>;

async function submitComment({
  text,
  postId,
  key,
  cache,
  busy,
  setSending,
  setError,
  setDraft,
  onUnavailable,
  language,
  onCountChange,
}: Readonly<{
  text: string;
  postId: number;
  key: ReturnType<typeof commentsKey>;
  cache: QueryClient;
  busy: React.MutableRefObject<boolean>;
  setSending: React.Dispatch<React.SetStateAction<boolean>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  setDraft: React.Dispatch<React.SetStateAction<string>>;
  onUnavailable: () => void;
  language: 'en' | 'es';
  onCountChange: () => void;
}>) {
  const trimmed = text.trim();
  if (!trimmed || busy.current) return;
  busy.current = true;
  setSending(true);
  setError('');
  try {
    const saved = await feedApi.addComment(postId, trimmed);
    cache.setQueryData<Comments>(key, (data) => {
      if (!data?.pages.length) return data;
      const pages = [...data.pages];
      const last = pages.length - 1;
      if (pages[last].next_after_id === null)
        pages[last] = { ...pages[last], items: [...pages[last].items, saved] };
      return { ...data, pages };
    });
    onCountChange();
    setDraft('');
  } catch (error) {
    if (postMissing(error)) onUnavailable();
    else setError(getTranslation(language)('feed.couldNotPostYourCommentYourText'));
  } finally {
    busy.current = false;
    setSending(false);
  }
}

async function deleteComment({
  comment,
  postId,
  key,
  cache,
  removing,
  setRemoving,
  setError,
  onUnavailable,
  refetch,
  language,
  onCountChange,
}: Readonly<{
  comment: Comment;
  postId: number;
  key: ReturnType<typeof commentsKey>;
  cache: QueryClient;
  removing: number | null;
  setRemoving: React.Dispatch<React.SetStateAction<number | null>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  onUnavailable: () => void;
  refetch: () => unknown;
  language: 'en' | 'es';
  onCountChange: () => void;
}>) {
  if (removing !== null) return;
  setRemoving(comment.id);
  setError('');
  try {
    await feedApi.removeComment(postId, comment.id);
    cache.setQueryData<Comments>(key, (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => item.id !== comment.id),
            })),
          }
        : data,
    );
    onCountChange();
  } catch (error) {
    if (postMissing(error)) void refetch();
    else setError(getTranslation(language)('feed.couldNotDeleteTheCommentTryAgain'));
  } finally {
    setRemoving(null);
  }
}

function postMissing(error: unknown) {
  return error instanceof ApiError && error.status === 404;
}

function PostCommentsContent({
  accountId,
  gone,
  pending,
  error,
  post,
  likePending,
  likeError,
  onLike,
  onAuthor,
  onWorkout,
  onUnavailable,
  onRetry,
}: Readonly<{
  accountId: number;
  gone: boolean;
  pending: boolean;
  error: boolean;
  post?: Post;
  likePending?: boolean;
  likeError?: boolean;
  onLike?: (post: Post) => void;
  onAuthor?: (post: Post) => void;
  onWorkout?: (post: Post) => void;
  onUnavailable: () => void;
  onRetry: () => void;
}>) {
  const language = useLanguage();
  const p = usePalette();
  if (gone)
    return (
      <Text accessibilityRole="alert" style={[ui.content, { color: p.ink }]}>
        {getTranslation(language)('feed.thisPostIsNoLongerAvailable')}
      </Text>
    );
  if (pending) return <Loading />;
  if (error)
    return (
      <View style={ui.content}>
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {getTranslation(language)('feed.couldNotLoadThisPost')}
        </Text>
        <AppAction
          label={getTranslation(language)('feed.retry')}
          variant="neutral"
          onPress={onRetry}
        />
      </View>
    );
  if (!post) return null;
  return (
    <PostComments
      accountId={accountId}
      post={post}
      likePending={likePending}
      likeError={likeError}
      onLike={onLike}
      onAuthor={onAuthor}
      onWorkout={onWorkout}
      onUnavailable={onUnavailable}
    />
  );
}

export function CommentsScreen({
  accountId,
  postId,
  likePending = false,
  likeError = false,
  onLike,
  onOptions,
  onAuthor,
  onWorkout,
  onBack,
}: Readonly<{
  accountId: number;
  postId: number;
  likePending?: boolean;
  likeError?: boolean;
  onLike?: (post: Post) => void;
  onOptions?: (post: Post) => void;
  onAuthor?: (post: Post) => void;
  onWorkout?: (post: Post) => void;
  onBack: () => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  const post = useQuery({
    queryKey: ['feed', accountId, 'post', postId],
    queryFn: ({ signal }) => feedApi.post(postId, signal),
    gcTime: 0,
    retry: (attempt, error) => !postMissing(error) && attempt < 1,
  });
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const gone = unavailable || postMissing(post.error);

  useEffect(() => {
    if (gone) removePost(cache, accountId, postId);
  }, [gone, cache, accountId, postId]);

  const currentPost = gone ? undefined : post.data;
  const showOptions = Boolean(
    currentPost && onOptions && (currentPost.is_mine || currentPost.workout),
  );

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={t('feed.post')}
        backLabel={t('feed.backToFeed')}
        navigationLabel={t('navigation.home')}
        onBack={onBack}
        actions={
          showOptions && currentPost && onOptions ? (
            <IconButton
              icon={<Feather name="more-horizontal" size={24} color={p.ink} />}
              label={t('feed.postOptions')}
              bare
              onPress={() => onOptions(currentPost)}
            />
          ) : undefined
        }
      />
      <PostCommentsContent
        accountId={accountId}
        gone={gone}
        pending={post.isPending}
        error={post.isError}
        post={post.data}
        likePending={likePending}
        likeError={likeError}
        onLike={onLike}
        onAuthor={onAuthor}
        onWorkout={onWorkout}
        onUnavailable={markUnavailable}
        onRetry={() => void post.refetch()}
      />
    </SafeAreaView>
  );
}

function CommentsList({
  accountId,
  post,
  likePending,
  likeError,
  onLike,
  onAuthor,
  onWorkout,
  items,
  pending,
  error,
  hasData,
  hasNextPage,
  fetching,
  fetchingNextPage,
  nextPageError,
  removing,
  onRetry,
  onNextPage,
  onRemove,
}: Readonly<{
  accountId: number;
  post: Post;
  likePending?: boolean;
  likeError?: boolean;
  onLike?: (post: Post) => void;
  onAuthor?: (post: Post) => void;
  onWorkout?: (post: Post) => void;
  items: Comment[];
  pending: boolean;
  error: boolean;
  hasData: boolean;
  hasNextPage: boolean;
  fetching: boolean;
  fetchingNextPage: boolean;
  nextPageError: boolean;
  removing: number | null;
  onRetry: () => void;
  onNextPage: () => void;
  onRemove: (comment: Comment) => void;
}>) {
  const language = useLanguage();
  let footer: React.ReactElement | null = null;
  if (fetchingNextPage) footer = <Loading />;
  else if (nextPageError) footer = <CommentsPageError language={language} onRetry={onNextPage} />;
  return (
    <FlatList
      contentContainerStyle={[ui.content, styles.commentsListContent]}
      keyboardShouldPersistTaps="handled"
      data={items}
      keyExtractor={(item) => String(item.id)}
      ListHeaderComponent={
        <View style={[ui.gap, styles.listHeader]}>
          <PostCard
            accountId={accountId}
            post={post}
            expandableDescription
            likePending={likePending}
            likeError={likeError}
            onLike={onLike}
            onAuthor={onAuthor}
            onWorkout={onWorkout}
          />
          {pending ? <Loading /> : null}
          {error && !hasData ? <CommentsLoadError language={language} onRetry={onRetry} /> : null}
        </View>
      }
      ListEmptyComponent={hasData ? <CommentsEmpty language={language} /> : undefined}
      renderItem={({ item, index }) => (
        <CommentRow
          accountId={accountId}
          item={item}
          isLast={index === items.length - 1}
          postIsMine={post.is_mine}
          language={language}
          removing={removing}
          onRemove={onRemove}
        />
      )}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (hasNextPage && !fetching && !nextPageError) onNextPage();
      }}
      ListFooterComponent={footer ?? undefined}
    />
  );
}

function CommentsPageError({
  language,
  onRetry,
}: Readonly<{ language: 'en' | 'es'; onRetry: () => void }>) {
  const p = usePalette();
  return (
    <View style={ui.gap}>
      <Text accessibilityRole="alert" style={{ color: p.danger }}>
        {getTranslation(language)('feed.couldNotLoadMoreComments')}
      </Text>
      <AppAction
        label={getTranslation(language)('feed.retry')}
        variant="neutral"
        onPress={onRetry}
      />
    </View>
  );
}

function CommentsLoadError({
  language,
  onRetry,
}: Readonly<{ language: 'en' | 'es'; onRetry: () => void }>) {
  const p = usePalette();
  return (
    <View style={ui.gap}>
      <Text accessibilityRole="alert" style={{ color: p.danger }}>
        {getTranslation(language)('feed.couldNotLoadComments')}
      </Text>
      <AppAction
        label={getTranslation(language)('feed.retry')}
        variant="neutral"
        onPress={onRetry}
      />
    </View>
  );
}

function CommentsEmpty({ language }: Readonly<{ language: 'en' | 'es' }>) {
  const p = usePalette();
  return (
    <View style={styles.commentRowWrap}>
      <View style={styles.treeGutter}>
        <View style={[styles.treeElbow, { borderColor: p['line-strong'] }]} />
      </View>
      <View style={styles.commentEmptyBody}>
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {getTranslation(language)('feed.noCommentsYetStartTheConversation')}
        </Text>
      </View>
    </View>
  );
}

function CommentRow({
  accountId,
  item,
  isLast,
  postIsMine,
  language,
  removing,
  onRemove,
}: Readonly<{
  accountId: number;
  item: Comment;
  isLast: boolean;
  postIsMine: boolean;
  language: 'en' | 'es';
  removing: number | null;
  onRemove: (comment: Comment) => void;
}>) {
  const p = usePalette();
  const author = authorName(item.author.display_name);
  return (
    <View style={styles.commentRowWrap}>
      <View style={styles.treeGutter}>
        {!isLast ? (
          <View style={[styles.treeTrunk, { backgroundColor: p['line-strong'] }]} />
        ) : null}
        <View style={[styles.treeElbow, { borderColor: p['line-strong'] }]} />
      </View>
      <View
        style={[
          styles.commentBodyWrap,
          !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line },
        ]}
      >
        <View style={styles.comment}>
          <PersonAvatar accountId={accountId} person={item.author} size={36} />
          <View style={{ flex: 1, gap: spacing['space-1'] }}>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              <Text style={[textStyles.label, { color: p.ink }]}>{author}</Text>
              {' · '}
              {relativeTime(item.created_at, undefined, language)}
            </Text>
            <Text style={[textStyles.body, { color: p.ink }]}>{item.comment}</Text>
          </View>
          {item.is_mine || postIsMine ? (
            <IconButton
              icon="trash-2"
              label={getTranslation(language)('feed.deleteCommentBy', { author })}
              disabled={removing !== null}
              onPress={() => onRemove(item)}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

function CommentComposer({
  language,
  error,
  draft,
  sending,
  onDraftChange,
  onSend,
}: Readonly<{
  language: 'en' | 'es';
  error: string;
  draft: string;
  sending: boolean;
  onDraftChange: (value: string) => void;
  onSend: () => void;
}>) {
  const p = usePalette();
  return (
    <View style={[styles.composer, { borderColor: p.line, backgroundColor: p['surface-200'] }]}>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {error}
        </Text>
      ) : null}
      <View style={ui.row}>
        <TextField
          accessibilityLabel={getTranslation(language)('feed.writeAComment')}
          placeholder={getTranslation(language)('feed.writeAComment')}
          value={draft}
          onChangeText={onDraftChange}
          maxLength={MAX_COMMENT_TEXT}
          multiline
          editable={!sending}
          containerStyle={{ flex: 1 }}
        />
        <IconButton
          icon={sending ? 'clock' : 'send'}
          label={getTranslation(language)('feed.sendComment')}
          onOverlay
          busy={sending}
          disabled={sending || !draft.trim()}
          onPress={onSend}
        />
      </View>
    </View>
  );
}

function PostComments({
  accountId,
  post,
  likePending,
  likeError,
  onLike,
  onAuthor,
  onWorkout,
  onUnavailable,
}: Readonly<{
  accountId: number;
  post: Post;
  likePending?: boolean;
  likeError?: boolean;
  onLike?: (post: Post) => void;
  onAuthor?: (post: Post) => void;
  onWorkout?: (post: Post) => void;
  onUnavailable: () => void;
}>) {
  const language = useLanguage();
  const cache = useQueryClient();
  const key = commentsKey(accountId, post.id);
  const comments = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) => feedApi.comments(post.id, pageParam, signal),
    getNextPageParam: (page) => page.next_after_id ?? undefined,
    retry: false,
  });
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<number | null>(null);
  const busy = useRef(false);
  const gone = postMissing(comments.error);
  useEffect(() => {
    if (gone) onUnavailable();
  }, [gone, onUnavailable]);

  function changeCount(delta: number) {
    updatePost(cache, accountId, post.id, (item) => ({
      ...item,
      comment_count: Math.max(0, item.comment_count + delta),
    }));
    cache.setQueryData<Post>(['feed', accountId, 'post', post.id], (item) =>
      item ? { ...item, comment_count: Math.max(0, item.comment_count + delta) } : item,
    );
  }

  function send() {
    void submitComment({
      text: draft,
      postId: post.id,
      key,
      cache,
      busy,
      setSending,
      setError,
      setDraft,
      onUnavailable,
      language,
      onCountChange: () => changeCount(1),
    });
  }

  function remove(comment: Comment) {
    void deleteComment({
      comment,
      postId: post.id,
      key,
      cache,
      removing,
      setRemoving,
      setError,
      onUnavailable,
      refetch: () => comments.refetch(),
      language,
      onCountChange: () => changeCount(-1),
    });
  }

  const items = comments.data?.pages.flatMap((page) => page.items) ?? [];
  if (gone) return null;

  return (
    <KeyboardAvoidingView
      style={ui.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <CommentsList
        accountId={accountId}
        post={post}
        likePending={likePending}
        likeError={likeError}
        onLike={onLike}
        onAuthor={onAuthor}
        onWorkout={onWorkout}
        items={items}
        pending={comments.isPending}
        error={comments.isError}
        hasData={Boolean(comments.data)}
        hasNextPage={comments.hasNextPage}
        fetching={comments.isFetching}
        fetchingNextPage={comments.isFetchingNextPage}
        nextPageError={comments.isFetchNextPageError}
        removing={removing}
        onRetry={() => void comments.refetch()}
        onNextPage={() => void comments.fetchNextPage({ cancelRefetch: false })}
        onRemove={remove}
      />
      <CommentComposer
        language={language}
        error={error}
        draft={draft}
        sending={sending}
        onDraftChange={setDraft}
        onSend={send}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  commentsListContent: {
    gap: 0,
  },
  listHeader: {
    paddingBottom: spacing['space-1'],
  },
  commentRowWrap: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingLeft: spacing['space-3'],
  },
  treeGutter: {
    width: 22,
    position: 'relative',
  },
  treeTrunk: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 2,
  },
  treeElbow: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 16,
    height: 30,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderBottomLeftRadius: radii['radius-md'],
  },
  commentBodyWrap: {
    flex: 1,
    minWidth: 0,
  },
  commentEmptyBody: {
    flex: 1,
    paddingTop: spacing['space-4'],
    paddingBottom: spacing['space-2'],
  },
  comment: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing['space-3'],
    paddingVertical: spacing['space-3'],
  },
  composer: {
    borderTopWidth: 1,
    padding: spacing['space-3'],
    gap: spacing['space-2'],
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
});
