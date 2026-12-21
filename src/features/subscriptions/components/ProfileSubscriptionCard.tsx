import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { Badge } from '@/components/Badge';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { formatEuroPrice, formatPlanDate, formatResetLabel } from '../format';
import { useOptionalSubscription } from './SubscriptionProvider';

/** Owner-only Free/Premium badge shown on ProfileScreen. Never render on other users' profiles. */
export function PlanTierBadge() {
  const language = useLanguage();
  const t = getTranslation(language);
  const sub = useOptionalSubscription();
  if (!sub?.subscription) return null;

  if (sub.subscription.is_premium) {
    return <Badge label={t('subscriptions.badgePremium')} icon="star" tone="brand" />;
  }
  return <Badge label={t('subscriptions.badgeFree')} tone="neutral" />;
}

/** Owner-only AI form checks allowance & Mock Premium management card shown in Profile. */
export function ProfileSubscriptionCard() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const sub = useOptionalSubscription();

  if (!sub) return null;
  if (sub.isLoading && !sub.subscription) return null;
  if (sub.isError && !sub.subscription) {
    return (
      <View style={[styles.card, { backgroundColor: p['surface-200'], borderColor: p.line }]}>
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {t('subscriptions.loadError')}
        </Text>
        <AppAction
          variant="neutral"
          compact
          label={t('subscriptions.retry')}
          onPress={() => void sub.refetch()}
        />
      </View>
    );
  }

  const data = sub.subscription;
  if (!data) return null;

  const price = formatEuroPrice(data.premium_price_eur, language);
  const days = data.billing_period_days;
  const endDate = formatPlanDate(data.premium_period_ends_at, language);

  if (data.is_premium) {
    const renewalLine = data.cancel_at_period_end
      ? t('subscriptions.endsOnDate', { date: endDate ?? '—' })
      : t('subscriptions.renewsOnDate', { date: endDate ?? '—' });

    return (
      <View
        testID="profile-subscription-card"
        style={[styles.card, { backgroundColor: p['surface-200'], borderColor: p.line }]}
      >
        <View style={styles.headerRow}>
          <Text style={[textStyles.label, { color: p.ink }]}>
            {t('subscriptions.aiFormChecks')}
          </Text>
          <Badge label={t('subscriptions.badgePremium')} icon="star" tone="brand" />
        </View>

        <Text style={[textStyles['title-md'], { color: p['brand-ink'] }]}>
          {t('subscriptions.unlimited')}
        </Text>

        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {t('subscriptions.premiumPlanSummary', { price, days })}
          {'\n'}
          {renewalLine} · {t('subscriptions.demoOnly')}
        </Text>

        {sub.statusNotice ? (
          <Text
            accessibilityRole="alert"
            style={[textStyles['body-sm'], { color: p['brand-ink'] }]}
          >
            {sub.statusNotice}
          </Text>
        ) : null}

        {sub.mutationError ? (
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {sub.mutationError}
          </Text>
        ) : null}

        {data.cancel_at_period_end ? (
          <AppAction
            testID="profile-restore-renewal-button"
            variant="positive"
            label={sub.mutating ? t('subscriptions.updating') : t('subscriptions.restoreRenewal')}
            disabled={sub.mutating}
            onPress={() => void sub.restore()}
          />
        ) : (
          <AppAction
            testID="profile-cancel-renewal-button"
            variant="neutral"
            label={sub.mutating ? t('subscriptions.updating') : t('subscriptions.cancelRenewal')}
            disabled={sub.mutating}
            onPress={() => void sub.cancel()}
          />
        )}
      </View>
    );
  }

  const limit = data.form_checks.limit ?? 0;
  const remaining = data.form_checks.remaining ?? 0;
  const resetText = formatResetLabel(data.form_checks.resets_at, days, language);
  const segmentCount = Math.min(limit, 20);
  const litSegments = limit > 0 ? Math.round((remaining / limit) * segmentCount) : 0;

  return (
    <View
      testID="profile-subscription-card"
      style={[styles.card, { backgroundColor: p['surface-200'], borderColor: p.line }]}
    >
      <View style={styles.headerRow}>
        <Text style={[textStyles.label, { color: p.ink }]}>{t('subscriptions.aiFormChecks')}</Text>
        <Badge label={t('subscriptions.badgeFree')} tone="neutral" />
      </View>

      {limit > 0 ? (
        <>
          <View style={styles.countRow}>
            <Text
              style={[textStyles['metric-md'], { color: p.ink, fontVariant: ['tabular-nums'] }]}
            >
              {remaining}
            </Text>
            <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
              {t('subscriptions.ofLimitLeft', { limit })}
            </Text>
          </View>

          <View style={styles.meter} accessibilityElementsHidden>
            {Array.from({ length: segmentCount }, (_, idx) => (
              <View
                key={idx}
                style={[
                  styles.segment,
                  {
                    backgroundColor: idx < litSegments ? p.brand : p['surface-300'],
                  },
                ]}
              />
            ))}
          </View>

          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {resetText} · {t('subscriptions.onlyUsableResultsCount')}
          </Text>
        </>
      ) : (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {t('subscriptions.noFreeChecksIncluded')}
        </Text>
      )}

      {sub.statusNotice ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
          {sub.statusNotice}
        </Text>
      ) : null}

      {sub.mutationError ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {sub.mutationError}
        </Text>
      ) : null}

      <AppAction
        testID="profile-upgrade-button"
        variant="primary"
        icon="star-outline"
        label={t('subscriptions.upgradeToPremium')}
        onPress={() => sub.openUpgrade()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    padding: spacing['space-4'],
    gap: spacing['space-3'],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing['space-2'],
  },
  meter: {
    flexDirection: 'row',
    gap: spacing['space-1'],
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: radii['radius-pill'],
  },
});
