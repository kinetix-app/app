import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TourTarget, useOptionalTour } from '@/features/tour';
import { useTranslation } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

/** Profile is a shell destination opened from the Home header, not a bottom-bar tab. */
export type HomeTab = 'home' | 'workout' | 'nutrition' | 'league' | 'profile';

export function BottomBar({
  tab,
  onSelect,
  onStart,
  canStart,
}: Readonly<{
  tab: HomeTab;
  onSelect: (tab: HomeTab) => void;
  onStart: () => void;
  canStart: boolean;
}>) {
  const p = usePalette();
  const t = useTranslation();
  const tour = useOptionalTour();
  const tourPlusActive = tour?.activeTarget === 'plus';
  const effectiveCanStart = canStart || tourPlusActive;
  const tabs = [
    { id: 'home', icon: 'home-outline', activeIcon: 'home', label: t('navigation.home') },
    {
      id: 'workout',
      icon: 'barbell-outline',
      activeIcon: 'barbell',
      label: t('navigation.workout'),
    },
    {
      id: 'nutrition',
      icon: 'nutrition-outline',
      activeIcon: 'nutrition',
      label: t('navigation.nutrition'),
    },
    { id: 'league', icon: 'trophy-outline', activeIcon: 'trophy', label: t('navigation.league') },
  ] as const;

  return (
    <SafeAreaView edges={['bottom']} style={{ backgroundColor: p['surface-200'] }}>
      <View
        accessibilityRole="tablist"
        accessibilityLabel={t('navigation.main')}
        style={[styles.bar, { backgroundColor: p['surface-200'], borderColor: p.line }]}
      >
        {tabs.map((item, index) => {
          const selected = tab === item.id;
          return (
            <React.Fragment key={item.id}>
              {index === 2 ? (
                <View style={styles.addWrap}>
                  <TourTarget id="plus">
                    <Pressable
                      testID="bottom-bar-start-workout"
                      accessibilityRole="button"
                      accessibilityLabel={t('navigation.startWorkout')}
                      accessibilityState={{ disabled: !effectiveCanStart }}
                      disabled={!effectiveCanStart}
                      onPress={() => {
                        if (tour?.handleTargetPress('plus')) return;
                        onStart();
                      }}
                      style={({ pressed }) => [
                        styles.add,
                        {
                          backgroundColor: p.brand,
                          borderColor: p['brand-soft'],
                          opacity: startOpacity(effectiveCanStart, pressed),
                        },
                      ]}
                    >
                      <Ionicons name="add" size={28} color={p['on-brand']} />
                    </Pressable>
                  </TourTarget>
                </View>
              ) : null}
              {item.id === 'workout' || item.id === 'league' ? (
                <TourTarget id={item.id} style={styles.tabTarget}>
                  <Pressable
                    accessibilityRole="tab"
                    aria-selected={selected}
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (tour?.handleTargetPress(item.id)) return;
                      onSelect(item.id);
                    }}
                    style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.65 : 1 }]}
                  >
                    <View
                      style={[
                        styles.indicator,
                        { backgroundColor: selected ? p.brand : 'transparent' },
                      ]}
                    />
                    <View
                      style={[
                        styles.iconWrap,
                        selected && {
                          backgroundColor: p['brand-soft'],
                          borderColor: p.line,
                          borderWidth: 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name={selected ? item.activeIcon : item.icon}
                        size={21}
                        color={selected ? p['brand-ink'] : p['ink-muted']}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        textStyles.caption,
                        {
                          color: selected ? p['brand-ink'] : p['ink-muted'],
                          fontWeight: selected ? '700' : '500',
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                </TourTarget>
              ) : (
                <Pressable
                  accessibilityRole="tab"
                  aria-selected={selected}
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    onSelect(item.id);
                  }}
                  style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.65 : 1 }]}
                >
                  <View
                    style={[
                      styles.indicator,
                      { backgroundColor: selected ? p.brand : 'transparent' },
                    ]}
                  />
                  <View
                    style={[
                      styles.iconWrap,
                      selected && {
                        backgroundColor: p['brand-soft'],
                        borderColor: p.line,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name={selected ? item.activeIcon : item.icon}
                      size={21}
                      color={selected ? p['brand-ink'] : p['ink-muted']}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      textStyles.caption,
                      {
                        color: selected ? p['brand-ink'] : p['ink-muted'],
                        fontWeight: selected ? '700' : '500',
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              )}
            </React.Fragment>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function startOpacity(canStart: boolean, pressed: boolean) {
  if (!canStart) return 0.45;
  return pressed ? 0.72 : 1;
}

const styles = StyleSheet.create({
  bar: {
    minHeight: sizes['tab-bar-height'],
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: spacing['space-2'],
    paddingHorizontal: spacing['space-2'],
    gap: spacing['space-1'],
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minWidth: 0,
    minHeight: sizes['tap-min'],
    paddingTop: spacing['space-1'],
  },
  tabTarget: {
    flex: 1,
    minWidth: 0,
  },
  indicator: {
    position: 'absolute',
    top: -1,
    width: 24,
    height: 2,
    borderRadius: radii['radius-pill'],
  },
  iconWrap: {
    width: 44,
    height: 30,
    borderRadius: radii['radius-sm'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  addWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['space-1'],
  },
  add: {
    width: 48,
    height: 48,
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
