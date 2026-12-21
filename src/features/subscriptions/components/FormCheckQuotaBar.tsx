import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { formatResetLabel } from '../format';
import { useOptionalSubscription } from './SubscriptionProvider';

/**
 * Displays remaining AI form checks (or Unlimited for Premium) alongside recording controls.
 * For Free accounts, tapping opens the Mock Premium upgrade sheet.
 */
export function FormCheckQuotaBar({
  onUpgrade,
  showResetHint = true,
  testID = 'form-check-quota-bar',
}: Readonly<{
  onUpgrade?: () => void;
  showResetHint?: boolean;
  testID?: string;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const sub = useOptionalSubscription();
  const data = sub?.subscription;

  if (!data) return null;

  if (data.is_premium || data.form_checks.unlimited) {
    return (
      <View testID={testID} style={styles.premiumRow}>
        <Ionicons name="flash" size={16} color={p['brand-ink']} />
        <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
          {t('subscriptions.unlimitedChecks')}
        </Text>
      </View>
    );
  }

  const limit = data.form_checks.limit ?? 0;
  const remaining = data.form_checks.remaining ?? 0;
  const label =
    limit > 0
      ? t('subscriptions.freeChecksLeft', { remaining, limit })
      : t('subscriptions.noFreeChecksIncluded');
  const resetText =
    limit > 0
      ? formatResetLabel(data.form_checks.resets_at, data.billing_period_days, language)
      : null;

  const handlePress = () => {
    if (onUpgrade) onUpgrade();
    else sub?.openUpgrade();
  };

  return (
    <View style={styles.container}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${t('subscriptions.openUpgradeHint')}`}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.counterButton,
          {
            backgroundColor: p['surface-200'],
            borderColor: remaining === 0 ? p.warning : p['line-strong'],
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <Ionicons name="flash" size={16} color={remaining === 0 ? p.warning : p['brand-ink']} />
        <Text
          style={[
            textStyles.label,
            {
              color: remaining === 0 ? p.warning : p['brand-ink'],
              flexShrink: 1,
              fontVariant: ['tabular-nums'],
            },
          ]}
        >
          {label}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={p['ink-muted']} />
      </Pressable>
      {showResetHint && resetText ? (
        <Text style={[textStyles.caption, { color: p['ink-muted'], textAlign: 'center' }]}>
          {resetText} · {t('subscriptions.manualLoggingAlwaysFree')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing['space-1'],
    alignItems: 'center',
  },
  premiumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-2'],
    paddingVertical: spacing['space-2'],
  },
  counterButton: {
    minHeight: sizes['tap-min'],
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-2'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-2'],
    alignSelf: 'stretch',
  },
});
