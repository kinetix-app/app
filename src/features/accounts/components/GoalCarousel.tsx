import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import type { Objective } from '../schemas';

export type GoalCarouselOption = Readonly<{
  value: Objective;
  label: string;
  description: string;
  labelEs: string;
  descriptionEs: string;
}>;

const goalImages: Record<Objective, ImageSourcePropType> = {
  build_muscle: require('../../../../assets/images/goal-build-muscle.jpg'),
  lose_fat: require('../../../../assets/images/goal-lose-fat.jpg'),
  gain_weight: require('../../../../assets/images/goal-gain-weight.jpg'),
  maintain_weight: require('../../../../assets/images/goal-maintain-weight.jpg'),
};

const CARD_GAP = spacing['space-3'];
const CARD_PEEK = spacing['space-6'];

export function GoalCarousel({
  options,
  selected,
  onSelect,
  disabled = false,
}: Readonly<{
  options: readonly GoalCarouselOption[];
  selected: Objective | null;
  onSelect: (value: Objective) => void;
  disabled?: boolean;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const window = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const initialIndex = selected
    ? Math.max(
        0,
        options.findIndex((o) => o.value === selected),
      )
    : 0;
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [containerWidth, setContainerWidth] = useState(
    Math.max(260, Math.min(window.width - spacing['space-4'] * 2, 640 - spacing['space-4'] * 2)),
  );
  const syncedSelected = useRef<Objective | null>(selected);

  const cardWidth = Math.max(240, Math.min(containerWidth - CARD_PEEK, 460));
  const cardHeight = Math.round(Math.max(210, Math.min(280, cardWidth * 0.66)));
  const snapInterval = cardWidth + CARD_GAP;

  useEffect(() => {
    if (!selected || syncedSelected.current === selected) return;
    syncedSelected.current = selected;
    const idx = options.findIndex((option) => option.value === selected);
    if (idx < 0) return;
    setActiveIndex(idx);
    scrollRef.current?.scrollTo({ x: idx * snapInterval, animated: false });
  }, [options, selected, snapInterval]);

  function handleLayout(event: LayoutChangeEvent) {
    const nextWidth = Math.floor(event.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== containerWidth) {
      setContainerWidth(nextWidth);
    }
  }

  function selectAt(index: number) {
    if (disabled) return;
    const clamped = Math.max(0, Math.min(options.length - 1, index));
    const option = options[clamped];
    if (!option) return;
    syncedSelected.current = option.value;
    setActiveIndex(clamped);
    scrollRef.current?.scrollTo({ x: clamped * snapInterval, animated: true });
    onSelect(option.value);
  }

  function handleSnap(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (disabled || snapInterval <= 0) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    const index = Math.max(0, Math.min(options.length - 1, Math.round(offsetX / snapInterval)));
    const option = options[index];
    if (!option) return;
    syncedSelected.current = option.value;
    setActiveIndex(index);
    onSelect(option.value);
  }

  const selectedOption = options.find((option) => option.value === selected);
  const selectedLabel = selectedOption
    ? es
      ? selectedOption.labelEs
      : selectedOption.label
    : null;

  return (
    <View onLayout={handleLayout} style={styles.root}>
      <ScrollView
        ref={scrollRef}
        testID="goal-carousel-scroll"
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={snapInterval}
        snapToAlignment="start"
        onMomentumScrollEnd={handleSnap}
        onScrollEndDrag={handleSnap}
        accessibilityRole="radiogroup"
        accessibilityLabel={getTranslation(language)('accountsUi.objective')}
        contentContainerStyle={{
          gap: CARD_GAP,
          paddingRight: Math.max(0, containerWidth - cardWidth),
        }}
      >
        {options.map((option, index) => {
          const isSelected = selected === option.value;
          const label = es ? option.labelEs : option.label;
          const description = es ? option.descriptionEs : option.description;
          return (
            <Pressable
              key={option.value}
              testID={`goal-card-${option.value}`}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityHint={description}
              aria-checked={isSelected}
              accessibilityState={{
                checked: isSelected,
                selected: isSelected,
                disabled,
              }}
              disabled={disabled}
              onPress={() => selectAt(index)}
              style={({ pressed }) => [
                styles.card,
                {
                  width: cardWidth,
                  height: cardHeight,
                  borderColor: isSelected ? p.brand : p['line-strong'],
                  borderWidth: isSelected ? 2 : 1,
                  opacity: disabled ? 0.55 : pressed ? 0.92 : 1,
                },
              ]}
            >
              <Image
                source={goalImages[option.value]}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
                style={styles.image}
              />
              <View style={styles.topRow}>
                <View style={styles.scrim}>
                  <Text style={[textStyles['title-md'], { color: p.ink }]}>{label}</Text>
                  <Text style={[textStyles['body-sm'], styles.description]}>{description}</Text>
                </View>
                <View
                  testID={isSelected ? `goal-check-${option.value}` : undefined}
                  style={[
                    styles.checkBadge,
                    {
                      borderColor: isSelected ? p.brand : 'rgba(255, 255, 255, 0.35)',
                      backgroundColor: isSelected ? p.brand : 'rgba(12, 18, 14, 0.65)',
                    },
                  ]}
                >
                  {isSelected ? (
                    <Ionicons name="checkmark" size={16} color={p['on-brand']} />
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.dotsRow}>
        {options.map((option, index) => {
          const isActive = selected ? selected === option.value : activeIndex === index;
          const label = es ? option.labelEs : option.label;
          return (
            <Pressable
              key={option.value}
              testID={`goal-dot-${option.value}`}
              accessibilityRole="button"
              accessibilityLabel={`${es ? 'Seleccionar' : 'Select'} ${label}`}
              accessibilityState={{ selected: isActive, disabled }}
              disabled={disabled}
              hitSlop={8}
              onPress={() => selectAt(index)}
              style={[
                styles.dot,
                {
                  width: isActive ? 24 : 8,
                  backgroundColor: isActive ? p.brand : p['line-strong'],
                },
              ]}
            />
          );
        })}
      </View>

      <View
        style={[
          styles.summaryBar,
          {
            backgroundColor: p['surface-200'],
            borderColor: selectedOption ? p.brand : p.line,
          },
        ]}
      >
        <Ionicons
          name={selectedOption ? 'checkmark-circle' : 'swap-horizontal-outline'}
          size={18}
          color={selectedOption ? p.brand : p['ink-muted']}
        />
        <Text
          numberOfLines={1}
          style={[
            textStyles['body-sm'],
            { color: selectedOption ? p.ink : p['ink-muted'], flex: 1 },
          ]}
        >
          {selectedLabel
            ? `${es ? 'Objetivo seleccionado' : 'Selected goal'}: ${selectedLabel}`
            : es
              ? 'Desliza o toca una tarjeta para elegir tu objetivo.'
              : 'Swipe or tap a card to choose your goal.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing['space-4'],
  },
  card: {
    borderRadius: radii['radius-lg'],
    overflow: 'hidden',
    backgroundColor: '#0C120E',
    position: 'relative',
  },
  image: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: spacing['space-3'],
    gap: spacing['space-2'],
  },
  scrim: {
    maxWidth: '72%',
    backgroundColor: 'rgba(12, 18, 14, 0.78)',
    borderRadius: radii['radius-md'],
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-2'],
    gap: spacing['space-1'],
  },
  description: {
    color: 'rgba(241, 246, 242, 0.85)',
  },
  checkBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-2'],
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-3'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
  },
});
