import React, { useEffect, useState } from 'react';
import { Animated, Image, PanResponder, Platform, Text, View } from 'react-native';

import { useReducedMotion } from '@/hooks/useReducedMotion';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import type { Objective } from '../schemas';

// Row and column within the transparent two-by-two athlete sheet.
const athlete = {
  build_muscle: [0, 0],
  lose_fat: [0, 1],
  gain_weight: [1, 0],
  maintain_weight: [1, 1],
} as const;
const artSize = 152;

export function GoalPreview({
  value,
  title,
  description,
  onSwipe,
}: Readonly<{
  value: Objective | null;
  title: string;
  description: string;
  onSwipe: (direction: 1 | -1) => void;
}>) {
  const p = usePalette();
  const [row, column] = athlete[value ?? 'lose_fat'];
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const transition = Animated.timing(progress, {
      toValue: 1,
      duration: 210,
      useNativeDriver: Platform.OS !== 'web',
    });
    transition.start();
    return () => transition.stop();
  }, [value, progress, reduced]);

  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 40) onSwipe(g.dx < 0 ? 1 : -1);
    },
  });

  return (
    <View
      {...swipe.panHandlers}
      style={{
        backgroundColor: p['brand-soft'],
        borderColor: p.line,
        borderWidth: 1,
        borderRadius: radii['radius-lg'],
        overflow: 'hidden',
        minHeight: 168,
        justifyContent: 'center',
      }}
    >
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={{
          position: 'absolute',
          right: 0,
          bottom: 0,
          width: artSize,
          height: artSize,
          overflow: 'hidden',
          transform: [
            { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
          ],
          opacity: progress,
        }}
      >
        <Image
          source={require('../../../../assets/images/goal-athletes.png')}
          accessible={false}
          style={{
            width: artSize * 2,
            height: artSize * 2,
            left: -column * artSize,
            top: -row * artSize,
          }}
        />
      </Animated.View>
      <View
        accessibilityLiveRegion="polite"
        style={{ padding: spacing['space-5'], paddingRight: artSize, gap: spacing['space-2'] }}
      >
        <Text style={[textStyles['title-lg'], { color: p['brand-ink'] }]}>{title}</Text>
        <Text style={[textStyles['body-sm'], { color: p.ink }]}>{description}</Text>
      </View>
    </View>
  );
}
