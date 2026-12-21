import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BrandLogo } from '@/components/BrandLogo';
import { colors } from '@/theme/colors';

export function BrandHeader() {
  return (
    <View style={styles.container}>
      <BrandLogo size={88} />
      <Text accessibilityRole="header" style={styles.title}>
        Kinetix
      </Text>
      <Text style={styles.tagline}>Stronger. Better. Every day.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', marginBottom: 38 },
  title: {
    color: colors.textPrimary,
    fontSize: 33,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 4,
  },
  tagline: { color: colors.icon, fontSize: 12, marginTop: 8 },
});
