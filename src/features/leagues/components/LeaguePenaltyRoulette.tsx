import { useTranslation } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { useMutation } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { revealPenalty } from '../penaltyDrawApi';
import { LeagueAction } from './LeagueUI';

export function LeaguePenaltyRoulette({
  leagueId,
  resultId,
  options,
}: Readonly<{ leagueId: number; resultId: number; options: string[] }>) {
  const t = useTranslation();
  const p = usePalette();
  const [preview, setPreview] = useState<string>();
  const [penalty, setPenalty] = useState<string>();
  const motionAllowed = useRef(false);
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reveal = useMutation({
    mutationFn: async () => {
      const saved = await revealPenalty(leagueId, resultId);
      if (options[saved.selected_index] !== saved.penalty) throw new Error('Invalid penalty draw');
      return saved;
    },
    retry: false,
  });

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
    };
  }, []);

  function spin() {
    if (inFlight.current) return;
    inFlight.current = true;
    reveal.mutate(undefined, {
      onSuccess: ({ selected_index: index, penalty: saved }) => {
        const totalSteps = options.length + 4;
        const start = (index + options.length - (totalSteps % options.length)) % options.length;
        function advance(step: number) {
          if (!motionAllowed.current || options.length === 1 || step >= totalSteps) {
            setPenalty(saved);
            setPreview(undefined);
            if (Platform.OS === 'ios') {
              AccessibilityInfo.announceForAccessibility(
                `${t('leaguePenaltyDraw.selected')}. ${saved}`,
              );
            }
            return;
          }
          setPreview(options[(start + step) % options.length]);
          const progress = step / totalSteps;
          timer.current = setTimeout(() => advance(step + 1), 32 + 160 * progress ** 2);
        }
        advance(0);
      },
      onError: () => {
        inFlight.current = false;
      },
    });
  }

  const spinning = reveal.isPending || preview !== undefined;
  return (
    <View style={{ gap: spacing['space-2'] }}>
      <Text accessibilityRole="header" style={[textStyles.label, { color: p.ink }]}>
        {t('leaguePenaltyDraw.title')}
      </Text>
      {preview !== undefined ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            minHeight: sizes['control-height'],
            justifyContent: 'center',
            borderRadius: radii['radius-md'],
            backgroundColor: p['surface-300'],
            padding: spacing['space-3'],
          }}
        >
          <Text numberOfLines={2} style={[textStyles.label, { color: p.ink, textAlign: 'center' }]}>
            {preview}
          </Text>
        </View>
      ) : null}
      {penalty !== undefined ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            gap: spacing['space-1'],
            borderRadius: radii['radius-md'],
            backgroundColor: p['brand-soft'],
            padding: spacing['space-3'],
          }}
        >
          <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
            {t('leaguePenaltyDraw.selected')}
          </Text>
          <Text style={[textStyles.body, { color: p.ink }]}>{penalty}</Text>
        </View>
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
