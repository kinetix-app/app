import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { Feather, Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { AvatarStack } from '@/features/friends/components/AvatarStack';
import { PersonAvatar } from '@/features/friends/components/PersonAvatar';
import { IconButton } from '@/features/training/components/ui';
import { WorkoutSummaryCard } from '@/features/training/components/WorkoutSummaryCard';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { authorName, countLabel, relativeTime } from '../format';
import {
  DETAIL_DESCRIPTION_LIMIT,
  FEED_DESCRIPTION_LIMIT,
  type Post,
  type WorkoutSummary,
} from '../schemas';
import { LeagueResultCard } from './LeagueResultCard';
import { PostImage } from './PostImage';

type PostCardProps = Readonly<{
  accountId: number;
  post: Post;
  likePending?: boolean;
  likeError?: boolean;
  onLike?: (post: Post) => void;
  onComments?: (post: Post) => void;
  onSeeMore?: (post: Post) => void;
  expandableDescription?: boolean;
  onOptions?: (post: Post) => void;
  onAuthor?: (post: Post) => void;
  onWorkout?: (post: Post) => void;
}>;

export function PostCard({
  accountId,
  post,
  likePending = false,
  likeError,
  onLike,
  onComments,
  onSeeMore,
  expandableDescription = false,
  onOptions,
  onAuthor,
  onWorkout,
}: PostCardProps) {
  const language = useLanguage();
  const p = usePalette();
  const name = authorName(post.author.display_name);
  return (
    <View
      testID={`post-${post.id}`}
      style={[styles.card, { backgroundColor: p['surface-200'], borderColor: p.line }]}
    >
      <View style={styles.header}>
        <PostByline accountId={accountId} post={post} name={name} onAuthor={onAuthor} />
        {onOptions && (post.is_mine || post.workout) ? (
          <IconButton
            icon={<Feather name="more-horizontal" size={24} color={p.ink} />}
            label={getTranslation(language)('feed.postOptions')}
            bare
            onPress={() => onOptions(post)}
          />
        ) : null}
      </View>
      <MediaCarousel accountId={accountId} post={post} name={name} />
      <PostBody
        post={post}
        name={name}
        onWorkout={onWorkout}
        onSeeMore={onSeeMore}
        expandableDescription={expandableDescription}
      />
      {onLike || onComments ? (
        <PostReactions
          post={post}
          name={name}
          likePending={likePending}
          onLike={onLike ? () => onLike(post) : undefined}
          onComments={onComments ? () => onComments(post) : undefined}
        />
      ) : null}
      <PostLikeError visible={Boolean(likeError)} language={language} />
    </View>
  );
}

function PostBody({
  post,
  name,
  onWorkout,
  onSeeMore,
  expandableDescription = false,
}: Readonly<{
  post: Post;
  name: string;
  onWorkout?: (post: Post) => void;
  onSeeMore?: (post: Post) => void;
  expandableDescription?: boolean;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const [expanded, setExpanded] = useState(false);

  const feedTruncated =
    Boolean(onSeeMore) &&
    (post.description_truncated || post.description.length > FEED_DESCRIPTION_LIMIT);
  const detailExpandable =
    expandableDescription && post.description.length > DETAIL_DESCRIPTION_LIMIT;

  let displayedDescription = post.description;
  if (feedTruncated) {
    displayedDescription = `${post.description.slice(0, FEED_DESCRIPTION_LIMIT).trimEnd()}…`;
  } else if (detailExpandable && !expanded) {
    displayedDescription = `${post.description.slice(0, DETAIL_DESCRIPTION_LIMIT).trimEnd()}…`;
  }

  return (
    <>
      {post.caption || post.description ? (
        <View style={styles.copy}>
          {post.caption ? (
            <Text accessibilityRole="header" style={[textStyles['title-lg'], { color: p.ink }]}>
              {post.caption}
            </Text>
          ) : null}
          {post.description ? (
            <>
              <Text style={[textStyles.body, { color: p.ink }]}>{displayedDescription}</Text>
              {feedTruncated && onSeeMore ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onSeeMore(post)}
                  hitSlop={spacing['space-1']}
                  style={({ pressed }) => ({
                    alignSelf: 'flex-start',
                    opacity: pressed ? 0.65 : 1,
                  })}
                >
                  <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
                    {t('feed.seeMore')}
                  </Text>
                </Pressable>
              ) : null}
              {detailExpandable ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpanded((current) => !current)}
                  hitSlop={spacing['space-1']}
                  style={({ pressed }) => ({
                    alignSelf: 'flex-start',
                    opacity: pressed ? 0.65 : 1,
                  })}
                >
                  <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
                    {t(expanded ? 'feed.seeLess' : 'feed.seeMore')}
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}
      {post.workout ? (
        <PostWorkoutSummary
          workout={post.workout}
          label={t('feed.seeSWorkout', { name })}
          onPress={onWorkout ? () => onWorkout(post) : undefined}
        />
      ) : null}
      {post.league_result ? (
        <LeagueResultCard summary={post.league_result} isPenalty={post.type === 'LEAGUE_PENALTY'} />
      ) : null}
    </>
  );
}

/** "Bob", "Bob and Ana" or "Bob, Ana and Carl" in the person's language. */
export function partnerNames(partners: readonly { display_name: string | null }[]) {
  const names = partners.map((person) => person.display_name ?? '—');
  if (names.length < 3) return names.join(' & ');
  return `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`;
}

function PostLikeError({
  visible,
  language,
}: Readonly<{ visible: boolean; language: 'en' | 'es' }>) {
  const p = usePalette();
  if (!visible) return null;
  return (
    <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
      {getTranslation(language)('feed.couldNotUpdateYourLikeTryAgain')}
    </Text>
  );
}

function likeActionLabel(liked: boolean, language: 'en' | 'es') {
  if (liked) return getTranslation(language)('feed.unlike');
  return getTranslation(language)('feed.like');
}

function PostReactions({
  post,
  name,
  likePending,
  onLike,
  onComments,
}: Readonly<{
  post: Post;
  name: string;
  likePending: boolean;
  onLike?: () => void;
  onComments?: () => void;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const likeAction = likeActionLabel(post.liked_by_me, language);
  const commentsLabel = getTranslation(language)('feed.commentsOnPostBy', { name });
  const commentCountLabel = countLabel(
    post.comment_count,
    getTranslation(language)('feed.comment'),
    getTranslation(language)('feed.comments_fa510e'),
  );
  return (
    <View style={styles.actions}>
      {onLike ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={getTranslation(language)('feed.postBy', { likeAction, name })}
          accessibilityState={{
            selected: post.liked_by_me,
            disabled: likePending,
            busy: likePending,
          }}
          disabled={likePending}
          onPress={onLike}
          style={({ pressed }) => [styles.action, { opacity: likePending || pressed ? 0.55 : 1 }]}
        >
          <Ionicons
            name={post.liked_by_me ? 'heart' : 'heart-outline'}
            size={24}
            color={post.liked_by_me ? p.brand : p.ink}
          />
          <Text style={[textStyles.label, styles.tabular, { color: p.ink }]}>
            {countLabel(
              post.like_count,
              getTranslation(language)('feed.like_0ae3df'),
              getTranslation(language)('feed.likes'),
            )}
          </Text>
        </Pressable>
      ) : null}
      {onComments ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${commentsLabel}, ${commentCountLabel}`}
          onPress={onComments}
          style={({ pressed }) => [styles.action, { opacity: pressed ? 0.55 : 1 }]}
        >
          <Ionicons name="chatbubble-outline" size={22} color={p.ink} />
          <Text style={[textStyles.label, styles.tabular, { color: p.ink }]}>
            {commentCountLabel}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.action}>
          <Ionicons name="chatbubble-outline" size={22} color={p['ink-muted']} />
          <Text style={[textStyles.label, styles.tabular, { color: p['ink-muted'] }]}>
            {commentCountLabel}
          </Text>
        </View>
      )}
    </View>
  );
}

function PostByline({
  accountId,
  post,
  name,
  onAuthor,
}: Readonly<{ accountId: number; post: Post; name: string; onAuthor?: (post: Post) => void }>) {
  const language = useLanguage();
  const p = usePalette();
  let visibilityLabel = '';
  if (post.visibility === 'PRIVATE') visibilityLabel = getTranslation(language)('feed.onlyYou');
  else if (post.visibility === 'LEAGUE')
    visibilityLabel = post.league_name
      ? getTranslation(language)('leaguePosts.bylineLeagueNamed', { name: post.league_name })
      : getTranslation(language)('leaguePosts.bylineLeague');
  const partners = post.workout?.jam?.partners ?? [];
  if (partners.length)
    return (
      <CollaborativeByline
        accountId={accountId}
        post={post}
        name={name}
        partners={partners}
        subtitle={relativeTime(post.created_at, undefined, language) + visibilityLabel}
        onAuthor={onAuthor}
      />
    );
  const byline = (
    <>
      <PersonAvatar accountId={accountId} person={post.author} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[textStyles['title-md'], { color: p.ink }]}>
          {name}
        </Text>
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {relativeTime(post.created_at, undefined, language)}
          {visibilityLabel}
        </Text>
      </View>
    </>
  );
  if (!onAuthor) return <View style={styles.author}>{byline}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={getTranslation(language)('feed.openSProfile', { name })}
      onPress={() => onAuthor(post)}
      style={({ pressed }) => [styles.author, { opacity: pressed ? 0.65 : 1 }]}
    >
      {byline}
    </Pressable>
  );
}

type Partner = NonNullable<WorkoutSummary['jam']>['partners'][number];

/** "Ana and Bob" or "Ana and 2 others" with overlapping pictures; tap to see everyone. */
function CollaborativeByline({
  accountId,
  post,
  name,
  partners,
  subtitle,
  onAuthor,
}: Readonly<{
  accountId: number;
  post: Post;
  name: string;
  partners: readonly Partner[];
  subtitle: string;
  onAuthor?: (post: Post) => void;
}>) {
  const t = getTranslation(useLanguage());
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const title =
    partners.length === 1
      ? t('feed.collaborativeTwo', { author: name, partner: authorName(partners[0].display_name) })
      : t('feed.collaborativeMany', { author: name, count: partners.length });
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('feed.seeWhoTrainedTogether', { names: title })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.author, { opacity: pressed ? 0.65 : 1 }]}
      >
        <AvatarStack accountId={accountId} people={[post.author, ...partners]} size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[textStyles['title-md'], { color: p.ink }]}>
            {title}
          </Text>
          <Text numberOfLines={1} style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {subtitle}
          </Text>
        </View>
      </Pressable>
      {open ? (
        <BottomSheet
          testID="post-collaborators"
          title={t('feed.trainedTogether')}
          closeLabel={t('feed.closeParticipants')}
          onClose={() => setOpen(false)}
        >
          <CollaboratorRow
            accountId={accountId}
            person={post.author}
            note={t('feed.postedThis')}
            onPress={
              onAuthor
                ? () => {
                    setOpen(false);
                    onAuthor(post);
                  }
                : undefined
            }
            openLabel={t('feed.openSProfile', { name })}
          />
          {partners.map((partner) => (
            <CollaboratorRow
              key={partner.id}
              accountId={accountId}
              person={partner}
              note={t('feed.trainedInTheJam')}
            />
          ))}
        </BottomSheet>
      ) : null}
    </>
  );
}

function CollaboratorRow({
  accountId,
  person,
  note,
  onPress,
  openLabel,
}: Readonly<{
  accountId: number;
  person: Partner;
  note: string;
  onPress?: () => void;
  openLabel?: string;
}>) {
  const p = usePalette();
  const content = (
    <>
      <PersonAvatar accountId={accountId} person={person} size={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[textStyles['title-md'], { color: p.ink }]}>
          {authorName(person.display_name)}
        </Text>
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{note}</Text>
      </View>
    </>
  );
  if (!onPress) return <View style={styles.author}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={openLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.author, { opacity: pressed ? 0.65 : 1 }]}
    >
      {content}
      <Ionicons name="chevron-forward" size={20} color={p['ink-muted']} />
    </Pressable>
  );
}

const PHOTO_ASPECT = 5 / 4;
const MAX_PHOTO_HEIGHT = 560;

function MediaCarousel({
  accountId,
  post,
  name,
}: Readonly<{ accountId: number; post: Post; name: string }>) {
  const language = useLanguage();
  const p = usePalette();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const total = post.media.length;
  if (!total) return null;
  // Full card width in a 4:5 portrait frame, as on Instagram, so photos are barely cropped.
  const height = Math.min(Math.round(width * PHOTO_ASPECT), MAX_PHOTO_HEIGHT);
  const gallery = post.media.map((item, position) => ({
    path: item.url,
    label: getTranslation(language)('socialAdditional.photoOfBy_370346', {
      value1: position + 1,
      value2: total,
      value3: name,
    }),
  }));
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.media}>
      {width ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(event) =>
            setIndex(Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1)))
          }
        >
          {gallery.map((item, position) => (
            <PostImage
              key={item.path}
              accountId={accountId}
              path={item.path}
              label={item.label}
              gallery={gallery}
              index={position}
              style={{ width, height, borderRadius: radii['radius-md'] }}
            />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.photoPlaceholder} />
      )}
      {total > 1 ? (
        <View
          style={styles.dots}
          accessibilityLabel={getTranslation(language)('socialAdditional.photoOf_e09e9d', {
            value1: index + 1,
            value2: total,
          })}
        >
          {post.media.map((item, position) => (
            <View
              key={item.id}
              style={[
                styles.dot,
                { backgroundColor: position === index ? p.brand : p['line-strong'] },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PostWorkoutSummary({
  workout,
  label,
  onPress,
}: Readonly<{ workout: WorkoutSummary; label: string; onPress?: () => void }>) {
  const language = useLanguage();
  const date = new Intl.DateTimeFormat(language, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(workout.ended_at));
  return (
    <WorkoutSummaryCard
      embedded
      title={workout.title}
      subtitle={date}
      durationSeconds={workout.duration_seconds}
      volumeKg={workout.total_volume_kg}
      exerciseCount={workout.exercise_count}
      open={onPress ? { label, onPress } : undefined}
    />
  );
}

const styles = StyleSheet.create({
  author: {
    flex: 1,
    minWidth: 0,
    minHeight: sizes['tap-min'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
  },
  card: {
    borderRadius: radii['radius-lg'],
    borderWidth: 1,
    padding: spacing['space-4'],
    gap: spacing['space-3'],
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] },
  copy: { gap: spacing['space-1'] },
  actions: { flexDirection: 'row', gap: spacing['space-4'] },
  action: {
    minHeight: sizes['tap-min'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
  tabular: { fontVariant: ['tabular-nums'] },
  media: { width: '100%', gap: spacing['space-2'] },
  photoPlaceholder: { aspectRatio: 1 / PHOTO_ASPECT, maxHeight: MAX_PHOTO_HEIGHT },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing['space-1'] },
  dot: { width: 8, height: 8, borderRadius: radii['radius-pill'] },
});
