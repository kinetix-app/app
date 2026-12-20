import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';

export type MacroSlice = Readonly<{
  grams: number | null;
  percent: number | null;
}>;

type MacroKey = 'protein' | 'carbohydrates' | 'fats';

const macroConfig: readonly {
  key: MacroKey;
  en: string;
  es: string;
  color: 'macro-protein' | 'macro-carbs' | 'macro-fat';
}[] = [
  { key: 'protein', en: 'Protein', es: 'Proteínas', color: 'macro-protein' },
  { key: 'carbohydrates', en: 'Carbs', es: 'Carbohidratos', color: 'macro-carbs' },
  { key: 'fats', en: 'Fat', es: 'Grasas', color: 'macro-fat' },
];

function validNumber(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= 0;
}

export function MacroDistribution({
  protein,
  carbohydrates,
  fats,
}: Readonly<{
  protein: MacroSlice;
  carbohydrates: MacroSlice;
  fats: MacroSlice;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const slices: Record<MacroKey, MacroSlice> = { protein, carbohydrates, fats };

  const percentages = macroConfig.map(({ key }) => {
    const value = slices[key].percent;
    return validNumber(value) ? value : 0;
  });
  const totalPercent = percentages.reduce((sum, value) => sum + value, 0);
  const divisor = Math.max(100, totalPercent);

  const barSummary = macroConfig
    .map(({ key, en, es }) => {
      const label = language === 'es' ? es : en;
      const slice = slices[key];
      const gramsText = validNumber(slice.grams) ? `${Math.round(slice.grams)}g` : '—';
      const pctText = validNumber(slice.percent) ? `${Math.round(slice.percent)}%` : '—';
      return `${label} ${gramsText} (${pctText})`;
    })
    .join(', ');

  return (
    <View style={styles.container}>
      <View
        accessible
        accessibilityRole="summary"
        accessibilityLabel={barSummary}
        testID="macro-distribution-bar"
        style={[styles.track, { backgroundColor: p['surface-300'], borderColor: p.line }]}
      >
        {macroConfig.map(({ key, color }, index) => {
          const share = percentages[index];
          if (share <= 0) return null;
          return (
            <View
              key={key}
              style={[
                styles.segment,
                {
                  width: `${(share / divisor) * 100}%`,
                  backgroundColor: p[color],
                },
              ]}
            />
          );
        })}
      </View>

      <View style={styles.tiles}>
        {macroConfig.map(({ key, en, es, color }) => {
          const label = language === 'es' ? es : en;
          const slice = slices[key];
          const gramsText = validNumber(slice.grams) ? `${Math.round(slice.grams)}g` : '—';
          const pctText = validNumber(slice.percent) ? `${Math.round(slice.percent)}%` : '—';
          return (
            <View
              key={key}
              style={[styles.tile, { backgroundColor: p['surface-300'], borderColor: p.line }]}
            >
              <View style={styles.tileHeader}>
                <View style={[styles.dot, { backgroundColor: p[color] }]} />
                <Text
                  numberOfLines={1}
                  style={[textStyles.caption, { color: p['ink-muted'], flexShrink: 1 }]}
                >
                  {label}
                </Text>
              </View>
              <Text style={[textStyles.label, styles.tabular, { color: p.ink }]}>{gramsText}</Text>
              <Text style={[textStyles.caption, styles.tabular, { color: p['ink-muted'] }]}>
                {pctText}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing['space-3'] },
  track: {
    height: 12,
    borderRadius: radii['radius-pill'],
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  segment: {
    height: '100%',
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing['space-2'],
  },
  tile: {
    flex: 1,
    minWidth: 0,
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-2'],
    gap: 2,
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-1'],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radii['radius-pill'],
  },
  tabular: { fontVariant: ['tabular-nums'] },
});
