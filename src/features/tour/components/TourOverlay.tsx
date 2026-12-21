import React, { useEffect } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { TOUR_STEP_ORDER, tourStepNumber, type TourStage } from '../types';
import { useOptionalTour } from './TourContext';

function stepCopy(
  stage: TourStage,
  activeTarget: string | null,
  t: ReturnType<typeof getTranslation>,
): { title: string; body: string } | null {
  switch (stage) {
    case 'step-plus':
      return { title: t('tour.stepPlusTitle'), body: t('tour.stepPlusBody') };
    case 'step-record':
      return { title: t('tour.stepRecordTitle'), body: t('tour.stepRecordBody') };
    case 'step-trainer':
      return { title: t('tour.stepTrainerTitle'), body: t('tour.stepTrainerBody') };
    case 'step-friends':
      return activeTarget === 'profile'
        ? { title: t('tour.stepFriendsTitle'), body: t('tour.stepFriendsProfileBody') }
        : { title: t('tour.stepFriendsTitle'), body: t('tour.stepFriendsBody') };
    case 'step-workout':
      return { title: t('tour.stepWorkoutTitle'), body: t('tour.stepWorkoutBody') };
    case 'step-jams':
      return { title: t('tour.stepJamsTitle'), body: t('tour.stepJamsBody') };
    case 'step-league':
      return { title: t('tour.stepLeagueTitle'), body: t('tour.stepLeagueBody') };
    case 'step-finish':
      return { title: t('tour.stepFinishTitle'), body: t('tour.stepFinishBody') };
    default:
      return null;
  }
}

/**
 * Floating spotlight scrim and accessible tooltip for active tour steps.
 * Uses 4 non-overlapping scrim rectangles around the target cutout so the
 * real highlighted control receives taps directly.
 */
export function TourOverlay() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useOptionalTour();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const stage = tour?.stage ?? 'idle';
  const stepNum = tourStepNumber(stage);
  const copy = tour ? stepCopy(stage, tour.activeTarget, t) : null;
  const visible = Boolean(tour && stepNum !== null && copy);

  useHardwareBack(() => {
    tour?.goBack();
    return true;
  }, visible);

  // Support Escape key on web for dismissal.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        tour?.skipTour();
      }
    };
    globalThis.addEventListener?.('keydown', onKeyDown);
    return () => globalThis.removeEventListener?.('keydown', onKeyDown);
  }, [visible, tour]);

  if (!visible || !tour || !copy || stepNum === null) return null;

  const rect = tour.targetRect;
  const pad = 4;
  const cutout = rect
    ? {
        top: Math.max(0, rect.y - pad),
        left: Math.max(0, rect.x - pad),
        right: Math.min(winWidth, rect.x + rect.width + pad),
        bottom: Math.min(winHeight, rect.y + rect.height + pad),
      }
    : null;

  const cardWidth = Math.min(winWidth - spacing['space-4'] * 2, 400);
  const cardLeft = Math.max(
    spacing['space-4'],
    Math.min(
      winWidth - cardWidth - spacing['space-4'],
      cutout ? cutout.left + (cutout.right - cutout.left) / 2 - cardWidth / 2 : spacing['space-4'],
    ),
  );

  // Place tooltip above or below the cutout, clamped safely inside viewport.
  const estimatedHeight = 180;
  const safeTop = insets.top + spacing['space-4'];
  const safeBottom = winHeight - insets.bottom - spacing['space-4'];
  let cardTop: number;
  if (cutout) {
    const spaceAbove = cutout.top - safeTop;
    const spaceBelow = safeBottom - cutout.bottom;
    if (spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove) {
      cardTop = Math.min(safeBottom - estimatedHeight, cutout.bottom + spacing['space-3']);
    } else {
      cardTop = Math.max(safeTop, cutout.top - estimatedHeight - spacing['space-3']);
    }
  } else {
    cardTop = Math.max(safeTop, Math.min(safeBottom - estimatedHeight, winHeight * 0.2));
  }

  // Lighter backdrop than modal scrim so the screen content remains clearly readable during the tour.
  const tourScrim = 'rgba(6, 12, 8, 0.30)';

  return (
    <View testID="tour-overlay" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {cutout ? (
        <>
          <View
            pointerEvents="auto"
            style={[
              styles.scrim,
              { backgroundColor: tourScrim, top: 0, left: 0, right: 0, height: cutout.top },
            ]}
          />
          <View
            pointerEvents="auto"
            style={[
              styles.scrim,
              {
                backgroundColor: tourScrim,
                top: cutout.bottom,
                left: 0,
                right: 0,
                bottom: 0,
              },
            ]}
          />
          <View
            pointerEvents="auto"
            style={[
              styles.scrim,
              {
                backgroundColor: tourScrim,
                top: cutout.top,
                left: 0,
                width: cutout.left,
                height: cutout.bottom - cutout.top,
              },
            ]}
          />
          <View
            pointerEvents="auto"
            style={[
              styles.scrim,
              {
                backgroundColor: tourScrim,
                top: cutout.top,
                left: cutout.right,
                right: 0,
                height: cutout.bottom - cutout.top,
              },
            ]}
          />
        </>
      ) : null}

      <View
        testID="tour-tooltip"
        accessibilityRole="summary"
        accessibilityLiveRegion="polite"
        style={[
          styles.tooltip,
          {
            top: cardTop,
            left: cardLeft,
            width: cardWidth,
            maxHeight: Math.max(160, winHeight * 0.42),
            backgroundColor: p['surface-200'],
            borderColor: p['line-strong'],
          },
        ]}
      >
        <ScrollView bounces={false} contentContainerStyle={styles.tooltipInner}>
          <View style={styles.topRow}>
            <Text style={[textStyles.overline, { color: p['brand-ink'] }]}>
              {t('tour.stepCounter', { step: stepNum, total: TOUR_STEP_ORDER.length })}
            </Text>
            <View style={styles.controls}>
              {stepNum > 1 ? (
                <Pressable
                  testID="tour-back-button"
                  accessibilityRole="button"
                  accessibilityLabel={t('tour.back')}
                  onPress={tour.goBack}
                  hitSlop={spacing['space-2']}
                  style={styles.textButton}
                >
                  <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
                    {t('tour.back')}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                testID="tour-skip-button"
                accessibilityRole="button"
                accessibilityLabel={t('tour.skipTour')}
                onPress={tour.skipTour}
                hitSlop={spacing['space-2']}
                style={styles.textButton}
              >
                <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
                  {t('tour.skipTour')}
                </Text>
              </Pressable>
            </View>
          </View>

          <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
            {copy.title}
          </Text>
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{copy.body}</Text>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    position: 'absolute',
    zIndex: 15,
  },
  tooltip: {
    position: 'absolute',
    zIndex: 30,
    borderRadius: radii['radius-lg'],
    borderWidth: 1,
    overflow: 'hidden',
  },
  tooltipInner: {
    padding: spacing['space-4'],
    gap: spacing['space-2'],
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
  },
  textButton: {
    minHeight: sizes['tap-min'] / 2,
    justifyContent: 'center',
    paddingHorizontal: spacing['space-1'],
  },
});
