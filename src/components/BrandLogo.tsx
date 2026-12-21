import React, { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '@/hooks/useReducedMotion';
import { usePalette } from '@/theme/tokens';

const logoSource = require('../../assets/images/splash-icon.png');

export function BrandLogo({ size = 84 }: Readonly<{ size?: number }>) {
  return (
    <Image
      source={logoSource}
      resizeMode="contain"
      accessible={false}
      importantForAccessibility="no"
      style={{ width: size, height: size }}
    />
  );
}

/** Branded animated loading screen used instead of generic full-screen spinners. */
export function BrandLoader({
  accessibilityLabel = 'Loading Kinetix',
  fullScreen = false,
  size = 88,
}: Readonly<{
  accessibilityLabel?: string;
  fullScreen?: boolean;
  size?: number;
}>) {
  const p = usePalette();
  const reduceMotion = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.06] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] });

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={[
        styles.container,
        fullScreen && [styles.fullScreen, { backgroundColor: p['surface-100'] }],
      ]}
    >
      <Animated.View style={{ transform: [{ scale }], opacity }}>
        <BrandLogo size={size} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  fullScreen: { flex: 1 },
});
