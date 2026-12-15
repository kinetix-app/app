import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton } from '@/features/training/components/ui';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { feedApi } from '../api';
import { blobToDataUri } from '../format';

export type PostPhotoRef = Readonly<{ path: string; label: string }>;

/** A post photo, fetched with auth once and shared by the thumbnail and the viewer. */
function usePostPhoto(accountId: number, path: string) {
  return useQuery({
    queryKey: ['feed', accountId, 'media', path],
    queryFn: async ({ signal }) => blobToDataUri(await feedApi.media(path, signal)),
    // Blob names are never reused, so a loaded photo stays valid while the feed is open.
    staleTime: Infinity,
    gcTime: 5 * 60 * 1000,
  });
}

/**
 * Post photos are private API resources: fetched with auth, then shown as data URIs.
 * Tapping opens them full screen; with `gallery`, as a carousel of all the post's photos.
 */
export function PostImage({
  accountId,
  path,
  label,
  style,
  gallery,
  index = 0,
}: Readonly<{
  accountId: number;
  path: string;
  label: string;
  style?: StyleProp<ViewStyle>;
  gallery?: readonly PostPhotoRef[];
  index?: number;
}>) {
  const language = useLanguage();
  const p = usePalette();
  const [expanded, setExpanded] = useState(false);
  const image = usePostPhoto(accountId, path);
  let content: React.ReactNode;
  if (image.data)
    content = (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={getTranslation(language)('feed.view', { label })}
          onPress={() => setExpanded(true)}
          style={StyleSheet.absoluteFill}
        >
          <Image
            accessibilityLabel={label}
            source={{ uri: image.data }}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
          />
        </Pressable>
        {expanded ? (
          <PhotoViewer
            accountId={accountId}
            photos={gallery ?? [{ path, label }]}
            initialIndex={gallery ? index : 0}
            onClose={() => setExpanded(false)}
          />
        ) : null}
      </>
    );
  else if (image.isError)
    content = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={getTranslation(language)('feed.retryLoading', { label })}
        onPress={() => {
          void image.refetch();
        }}
        style={styles.retry}
      >
        <Feather name="image" size={28} color={p['ink-muted']} />
        <Text style={[textStyles['body-sm'], { color: p.ink, textAlign: 'center' }]}>
          {getTranslation(language)('feed.couldNotLoadPhotoTapToRetry')}
        </Text>
      </Pressable>
    );
  else
    content = (
      <ActivityIndicator
        accessibilityLabel={getTranslation(language)('feed.loading', { label })}
        color={p.brand}
      />
    );
  return (
    <View style={[styles.frame, { backgroundColor: p['surface-300'] }, style]}>{content}</View>
  );
}

/** Full-screen photos, uncropped; swipe or use the arrows to go through them. */
function PhotoViewer({
  accountId,
  photos,
  initialIndex,
  onClose,
}: Readonly<{
  accountId: number;
  photos: readonly PostPhotoRef[];
  initialIndex: number;
  onClose: () => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(initialIndex);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // The page reached by swiping, which needs no scrolling; the arrows scroll.
  const swiped = useRef<number | null>(null);
  const total = photos.length;

  useEffect(() => {
    if (swiped.current === index) return;
    swiped.current = null;
    if (width) scroller.current?.scrollTo({ x: index * width, animated: false });
  }, [index, width]);

  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <SafeAreaView
        accessibilityViewIsModal
        style={[styles.viewer, { backgroundColor: p['surface-100'] }]}
      >
        <View style={styles.viewerHeader}>
          {total > 1 ? (
            <Text style={[textStyles.label, styles.counter, { color: p.ink }]}>
              {t('socialAdditional.photoOf_e09e9d', { value1: index + 1, value2: total })}
            </Text>
          ) : null}
          <IconButton icon="x" label={t('feed.closePhoto')} onPress={onClose} />
        </View>
        <View
          testID="photo-viewer-frame"
          style={styles.fullPhoto}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          <ScrollView
            ref={scroller}
            testID="photo-viewer-pages"
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={(event) => {
              if (!width) return;
              const next = Math.min(
                Math.max(Math.round(event.nativeEvent.contentOffset.x / width), 0),
                total - 1,
              );
              if (next === index) return;
              swiped.current = next;
              setIndex(next);
            }}
          >
            {photos.map((photo) => (
              <ViewerPhoto key={photo.path} accountId={accountId} photo={photo} width={width} />
            ))}
          </ScrollView>
        </View>
        {total > 1 ? (
          <View style={styles.viewerControls}>
            <IconButton
              icon="chevron-left"
              label={t('feed.previousPhoto')}
              disabled={index === 0}
              onPress={() => setIndex(Math.max(index - 1, 0))}
            />
            <View style={styles.dots}>
              {photos.map((photo, position) => (
                <View
                  key={photo.path}
                  style={[
                    styles.dot,
                    { backgroundColor: position === index ? p.brand : p['line-strong'] },
                  ]}
                />
              ))}
            </View>
            <IconButton
              icon="chevron-right"
              label={t('feed.nextPhoto')}
              disabled={index >= total - 1}
              onPress={() => setIndex(Math.min(index + 1, total - 1))}
            />
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function ViewerPhoto({
  accountId,
  photo,
  width,
}: Readonly<{ accountId: number; photo: PostPhotoRef; width: number }>) {
  const language = useLanguage();
  const p = usePalette();
  const image = usePostPhoto(accountId, photo.path);
  return (
    <View style={[styles.page, { width }]}>
      {image.data ? (
        <Image
          accessibilityLabel={getTranslation(language)('feed.enlarged', { label: photo.label })}
          source={{ uri: image.data }}
          resizeMode="contain"
          style={styles.pagePhoto}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel={getTranslation(language)('feed.loading', { label: photo.label })}
          color={p.brand}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, padding: spacing['space-3'], gap: spacing['space-2'] },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  counter: { flex: 1, fontVariant: ['tabular-nums'] },
  fullPhoto: { flex: 1, width: '100%' },
  page: { height: '100%', alignItems: 'center', justifyContent: 'center' },
  pagePhoto: { width: '100%', height: '100%' },
  viewerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing['space-1'] },
  dot: { width: 8, height: 8, borderRadius: radii['radius-pill'] },
  frame: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  retry: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-2'],
    padding: spacing['space-4'],
    minHeight: 44,
  },
});
