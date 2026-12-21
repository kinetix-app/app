import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { useOptionalTour } from './TourContext';

const HERO_ART_SIZE = 200;

/**
 * First-run welcome bottom sheet offered on the first Feed visit after onboarding.
 * Also shown when replaying the tour from Profile.
 */
export function WelcomeTourModal() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useOptionalTour();

  const visible = tour?.stage === 'welcome';
  if (!visible || !tour) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={tour.skipTour}>
      <View style={[styles.scrim, { backgroundColor: p.scrim }]}>
        <SafeAreaView
          edges={['bottom']}
          testID="tour-welcome-modal"
          accessibilityViewIsModal
          accessibilityLabel={t('tour.welcomeTitle')}
          style={[
            styles.sheet,
            { backgroundColor: p['surface-200'], borderColor: p['line-strong'] },
          ]}
        >
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            <View style={[styles.hero, { backgroundColor: p['brand-soft'] }]}>
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={styles.artFrame}
              >
                <Image
                  source={require('../../../../assets/images/goal-athletes.png')}
                  accessible={false}
                  style={styles.artSprite}
                />
              </View>
              <View
                pointerEvents="none"
                style={[styles.heroFade, { backgroundColor: p['surface-200'] }]}
              />
            </View>

            <View style={styles.body}>
              <Text style={[textStyles.overline, { color: p['brand-ink'] }]}>
                {t('tour.quickTourBadge')}
              </Text>

              <Text accessibilityRole="header" style={[textStyles['display-md'], { color: p.ink }]}>
                {t('tour.welcomeTitle')}
              </Text>

              <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
                {t('tour.welcomeBody')}
              </Text>

              <View style={styles.actions}>
                <AppAction
                  testID="tour-start-button"
                  variant="primary"
                  label={t('tour.startTour')}
                  onPress={() => tour.startTour(tour.isReplay)}
                />
                <Pressable
                  testID="tour-welcome-skip-button"
                  accessibilityRole="button"
                  accessibilityLabel={t('tour.skipTour')}
                  onPress={tour.skipTour}
                  style={({ pressed }) => [styles.skipButton, { opacity: pressed ? 0.65 : 1 }]}
                >
                  <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
                    {t('tour.skipTour')}
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    borderTopLeftRadius: radii['radius-xl'],
    borderTopRightRadius: radii['radius-xl'],
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  content: {
    paddingBottom: spacing['space-4'],
  },
  hero: {
    height: HERO_ART_SIZE,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  artFrame: {
    width: HERO_ART_SIZE,
    height: HERO_ART_SIZE,
    overflow: 'hidden',
  },
  artSprite: {
    width: HERO_ART_SIZE * 2,
    height: HERO_ART_SIZE * 2,
    left: 0,
    top: 0,
  },
  heroFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -14,
    height: 28,
    opacity: 0.85,
  },
  body: {
    paddingHorizontal: spacing['space-5'],
    paddingTop: spacing['space-4'],
    gap: spacing['space-2'],
  },
  actions: {
    gap: spacing['space-2'],
    marginTop: spacing['space-3'],
  },
  skipButton: {
    minHeight: sizes['tap-min'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
