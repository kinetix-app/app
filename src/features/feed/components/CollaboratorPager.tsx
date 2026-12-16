import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { IconButton } from '@/components/IconButton';
import { PersonAvatar } from '@/features/friends/components/PersonAvatar';
import { formatWorkoutVolume } from '@/features/training/workoutFormat';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { authorName } from '../format';
import type { CollaboratorWorkout } from '../schemas';

/**
 * One page per person in a collaborative Jam post, like the photo carousel: swipe (or use
 * the arrows) to switch whose workout the detail below shows.
 */
export function CollaboratorPager({
  accountId,
  items,
  index,
  onChange,
}: Readonly<{
  accountId: number;
  items: readonly CollaboratorWorkout[];
  index: number;
  onChange: (index: number) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const [width, setWidth] = useState(0);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const total = items.length;
  // The page the person swiped to; the arrows scroll there instead.
  const swiped = useRef<number | null>(null);

  useEffect(() => {
    if (swiped.current === index) return;
    swiped.current = null;
    if (width) scroller.current?.scrollTo({ x: index * width, animated: true });
  }, [index, width]);

  const go = (next: number) => onChange(Math.min(Math.max(next, 0), total - 1));
  const current = items[index];

  return (
    <View testID="collaborator-pager" style={{ gap: spacing['space-2'] }}>
      <View
        testID="collaborator-pages-frame"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {width ? (
          <ScrollView
            ref={scroller}
            testID="collaborator-pages"
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            // onScroll, not onMomentumScrollEnd, which browsers never fire.
            onScroll={(event) => {
              const next = Math.min(
                Math.max(Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1)), 0),
                total - 1,
              );
              if (next === index) return;
              swiped.current = next;
              onChange(next);
            }}
          >
            {items.map((item) => (
              <View
                key={item.person.id}
                style={[
                  styles.page,
                  { width, backgroundColor: p['brand-soft'], borderColor: p.line },
                ]}
              >
                <PersonAvatar accountId={accountId} person={item.person} size={44} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[textStyles['title-md'], { color: p.ink }]}>
                    {authorName(item.person.display_name)}
                  </Text>
                  <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
                    {item.is_author ? t('feed.postedThis') : t('feed.trainedInTheJam')}
                    {' · '}
                    {formatWorkoutVolume(item.workout.total_volume_kg)}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={{ height: 76 }} />
        )}
      </View>
      <View style={styles.controls}>
        <IconButton
          label={t('feed.previousCollaborator')}
          icon="chevron-back"
          disabled={index === 0}
          onPress={() => go(index - 1)}
        />
        <View
          accessibilityRole="text"
          accessibilityLabel={t('feed.collaboratorPage', {
            value1: index + 1,
            value2: total,
            name: authorName(current?.person.display_name ?? null),
          })}
          style={styles.dots}
        >
          {items.map((item, position) => (
            <View
              key={item.person.id}
              style={[
                styles.dot,
                { backgroundColor: position === index ? p.brand : p['line-strong'] },
              ]}
            />
          ))}
        </View>
        <IconButton
          label={t('feed.nextCollaborator')}
          icon="chevron-forward"
          disabled={index >= total - 1}
          onPress={() => go(index + 1)}
        />
      </View>
      <Text style={[textStyles['body-sm'], { color: p['ink-muted'], textAlign: 'center' }]}>
        {t('feed.swipeToSeeEachWorkout')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
    padding: spacing['space-4'],
    borderRadius: radii['radius-lg'],
    borderWidth: 1,
  },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing['space-1'] },
  dot: { width: 8, height: 8, borderRadius: radii['radius-pill'] },
});
