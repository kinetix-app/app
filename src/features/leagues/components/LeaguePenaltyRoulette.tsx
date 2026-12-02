import { useTranslation } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Text, View } from 'react-native';
import { revealPenalty } from '../penaltyDrawApi';
import { createRouletteFeedback, type RouletteFeedback } from '../rouletteFeedback';
import { LeagueAction, LeagueIconButton } from './LeagueUI';

export type RouletteStep = {
  optionIndex: number;
  delayMs: number;
};

const MIN_ROULETTE_STEPS = 20;
const MAX_ROULETTE_STEPS = 24;
const INITIAL_STEP_DELAY_MS = 75;
const MAX_EXTRA_DELAY_MS = 465;

export function buildRouletteSchedule(optionCount: number, selectedIndex: number): RouletteStep[] {
  if (optionCount <= 1) return [];
  const totalSteps = Math.min(MAX_ROULETTE_STEPS, Math.max(MIN_ROULETTE_STEPS, optionCount * 3));
  const startIndex = (selectedIndex - (totalSteps % optionCount) + optionCount) % optionCount;
  return Array.from({ length: totalSteps }, (_, step) => {
    const progress = totalSteps > 1 ? step / (totalSteps - 1) : 1;
    return {
      optionIndex: (startIndex + step) % optionCount,
      delayMs: Math.round(INITIAL_STEP_DELAY_MS + MAX_EXTRA_DELAY_MS * progress ** 3),
    };
  });
}

export function LeaguePenaltyRoulette({
  leagueId,
  resultId,
  options,
  onRevealed,
}: Readonly<{
  leagueId: number;
  resultId: number;
  options: string[];
  onRevealed?: (penalty: string) => void;
}>) {
  const t = useTranslation();
  const p = usePalette();
  const [previewIndex, setPreviewIndex] = useState<number>();
  const [penalty, setPenalty] = useState<string>();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const motionAllowed = useRef(false);
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const feedback = useRef<RouletteFeedback | null>(null);
  const [slotShift] = useState(() => new Animated.Value(0));
  const [revealScale] = useState(() => new Animated.Value(1));
  const useNativeDriver = Platform.OS !== 'web';
  const reveal = useMutation({
    mutationFn: async () => {
      const saved = await revealPenalty(leagueId, resultId);
      if (options[saved.selected_index] !== saved.penalty) throw new Error('Invalid penalty draw');
      return saved;
    },
    retry: false,
  });

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    let active = true;
    const setPreference = (reduced: boolean) => {
      if (active) motionAllowed.current = !reduced;
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(setPreference, () => undefined);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setPreference);
    return () => {
      active = false;
      listener?.remove();
      clearTimeout(timer.current);
      slotShift.stopAnimation();
      revealScale.stopAnimation();
      feedback.current?.release();
      feedback.current = null;
    };
  }, [revealScale, slotShift]);

  function getFeedback() {
    feedback.current ??= createRouletteFeedback();
    return feedback.current;
  }

  function animateTick(durationMs: number) {
    slotShift.setValue(10);
    Animated.timing(slotShift, {
      toValue: 0,
      duration: Math.min(220, Math.max(55, Math.round(durationMs * 0.7))),
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    }).start();
  }

  function animateReveal() {
    revealScale.setValue(0.94);
    Animated.sequence([
      Animated.timing(revealScale, {
        toValue: 1.03,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(revealScale, {
        toValue: 1,
        duration: 160,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver,
      }),
    ]).start();
  }

  function spin() {
    if (inFlight.current) return;
    inFlight.current = true;
    reveal.mutate(undefined, {
      onSuccess: ({ selected_index: index, penalty: saved }) => {
        const schedule = buildRouletteSchedule(options.length, index);
        function finish() {
          setPenalty(saved);
          setPreviewIndex(undefined);
          onRevealed?.(saved);
          getFeedback().reveal(soundEnabledRef.current);
          if (motionAllowed.current) animateReveal();
          if (Platform.OS === 'ios') {
            AccessibilityInfo.announceForAccessibility(
              `${t('leaguePenaltyDraw.selected')}. ${saved}`,
            );
          }
        }
        function advance(stepIndex: number) {
          if (!motionAllowed.current || schedule.length === 0 || stepIndex >= schedule.length) {
            finish();
            return;
          }
          const step = schedule[stepIndex];
          const progress = schedule.length > 1 ? stepIndex / (schedule.length - 1) : 1;
          setPreviewIndex(step.optionIndex);
          animateTick(step.delayMs);
          getFeedback().tick(progress, soundEnabledRef.current);
          timer.current = setTimeout(() => advance(stepIndex + 1), step.delayMs);
        }
        advance(0);
      },
      onError: () => {
        inFlight.current = false;
      },
    });
  }

  const spinning = reveal.isPending || previewIndex !== undefined;
  const prevOption =
    previewIndex === undefined
      ? undefined
      : options[(previewIndex - 1 + options.length) % options.length];
  const currentOption = previewIndex === undefined ? undefined : options[previewIndex];
  const nextOption =
    previewIndex === undefined ? undefined : options[(previewIndex + 1) % options.length];

  return (
    <View style={{ gap: spacing['space-2'] }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing['space-2'],
        }}
      >
        <Text accessibilityRole="header" style={[textStyles.label, { color: p.ink, flex: 1 }]}>
          {t('leaguePenaltyDraw.title')}
        </Text>
        <LeagueIconButton
          label={t(soundEnabled ? 'leaguePenaltyDraw.muteSound' : 'leaguePenaltyDraw.unmuteSound')}
          icon={soundEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
          onPress={() => setSoundEnabled((enabled) => !enabled)}
        />
      </View>
      {currentOption !== undefined ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            gap: spacing['space-1'],
            borderRadius: radii['radius-md'],
            borderWidth: 1,
            borderColor: p['line-strong'],
            backgroundColor: p['surface-300'],
            paddingVertical: spacing['space-2'],
            paddingHorizontal: spacing['space-3'],
            overflow: 'hidden',
          }}
        >
          <Text
            numberOfLines={1}
            style={[
              textStyles['body-sm'],
              { color: p['ink-muted'], textAlign: 'center', opacity: 0.45 },
            ]}
          >
            {prevOption}
          </Text>
          <Animated.View
            style={{
              minHeight: sizes['control-height'],
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing['space-2'],
              borderRadius: radii['radius-sm'],
              borderWidth: 1.5,
              borderColor: p.warning,
              backgroundColor: p['surface-200'],
              paddingHorizontal: spacing['space-2'],
              paddingVertical: spacing['space-2'],
              transform: [{ translateY: slotShift }],
            }}
          >
            <Ionicons name="caret-forward" size={16} color={p.warning} />
            <Text
              numberOfLines={2}
              style={[textStyles.label, { color: p.ink, textAlign: 'center', flex: 1 }]}
            >
              {currentOption}
            </Text>
            <Ionicons name="caret-back" size={16} color={p.warning} />
          </Animated.View>
          <Text
            numberOfLines={1}
            style={[
              textStyles['body-sm'],
              { color: p['ink-muted'], textAlign: 'center', opacity: 0.45 },
            ]}
          >
            {nextOption}
          </Text>
        </View>
      ) : null}
      {penalty !== undefined ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={{
            gap: spacing['space-1'],
            borderRadius: radii['radius-md'],
            borderWidth: 1.5,
            borderColor: p.brand,
            backgroundColor: p['brand-soft'],
            padding: spacing['space-3'],
            transform: [{ scale: revealScale }],
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-2'] }}>
            <Ionicons name="flame-outline" size={18} color={p['brand-ink']} />
            <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
              {t('leaguePenaltyDraw.selected')}
            </Text>
          </View>
          <Text style={[textStyles.body, { color: p.ink }]}>{penalty}</Text>
        </Animated.View>
      ) : (
        <>
          {reveal.isError ? (
            <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
              {t('leaguePenaltyDraw.revealError')}
            </Text>
          ) : null}
          <LeagueAction
            label={t(spinning ? 'leaguePenaltyDraw.spinning' : 'leaguePenaltyDraw.spin')}
            icon="refresh-outline"
            variant="positive"
            disabled={spinning}
            onPress={spin}
          />
        </>
      )}
    </View>
  );
}
