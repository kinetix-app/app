import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { Badge } from '@/components/Badge';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { formatEuroPrice, formatPlanDate, formatResetLabel } from '../format';
import type { Subscription } from '../schemas';
import { type SubscriptionController, useOptionalSubscription } from './SubscriptionProvider';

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

function SubscriptionFeedback({ notice, error }: Readonly<{ notice: string; error: string }>) {
  const p = usePalette();
  return (
    <>
      {notice ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
          {notice}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {error}
        </Text>
      ) : null}
    </>
  );
}

function PremiumPlanCard({
  data,
  sub,
}: Readonly<{ data: Subscription; sub: SubscriptionController }>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const price = formatEuroPrice(data.premium_price_eur, language);
  const days = data.billing_period_days;
  const endDate = formatPlanDate(data.premium_period_ends_at, language) ?? '—';
  const renewalLine = data.cancel_at_period_end
    ? t('subscriptions.endsOnDate', { date: endDate })
    : t('subscriptions.renewsOnDate', { date: endDate });

  return (
    <View
      testID="profile-subscription-card"
      style={[styles.card, { backgroundColor: p['surface-200'], borderColor: p.line }]}
    >
      <View style={styles.headerRow}>
        <Text style={[textStyles.label, { color: p.ink }]}>{t('subscriptions.aiFormChecks')}</Text>
        <Badge label={t('subscriptions.badgePremium')} icon="star" tone="brand" />
      </View>

      <Text style={[textStyles['title-md'], { color: p['brand-ink'] }]}>
        {t('subscriptions.unlimited')}
      </Text>

      <View style={[styles.dividerRow, { borderTopColor: p.line }]}>
        <Text style={[textStyles.label, { color: p.ink }]}>
          {t('subscriptions.aiTrainerMessages')}
        </Text>
        <Text testID="profile-trainer-quota" style={[textStyles.label, { color: p['brand-ink'] }]}>
          {t('subscriptions.unlimitedTrainerMessages')}
        </Text>
      </View>

      <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
        {t('subscriptions.premiumPlanSummary', { price, days })}
        {'\n'}
        {renewalLine} · {t('subscriptions.demoOnly')}
      </Text>

      <SubscriptionFeedback notice={sub.statusNotice} error={sub.mutationError} />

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

function FreePlanCard({
  data,
  sub,
}: Readonly<{ data: Subscription; sub: SubscriptionController }>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const limit = data.form_checks.limit ?? 0;
  const remaining = data.form_checks.remaining ?? 0;
  const resetText = formatResetLabel(
    data.form_checks.resets_at,
    data.billing_period_days,
    language,
  );
  const segmentCount = Math.min(limit, 20);
  const litSegments = limit > 0 ? Math.round((remaining / limit) * segmentCount) : 0;
  const trainerLimit = data.agent_answers.lifetime_limit ?? 0;
  const trainerRemaining = data.agent_answers.remaining ?? 0;
  const trainerSegments = Math.min(trainerLimit, 20);
  const trainerLitSegments =
    trainerLimit > 0 ? Math.round((trainerRemaining / trainerLimit) * trainerSegments) : 0;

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
                  { backgroundColor: idx < litSegments ? p.brand : p['surface-300'] },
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

      <View
        testID="profile-trainer-quota"
        style={[styles.dividerSection, { borderTopColor: p.line }]}
      >
        <Text style={[textStyles.label, { color: p.ink }]}>
          {t('subscriptions.aiTrainerMessages')}
        </Text>
        {trainerLimit > 0 ? (
          <>
            <View style={styles.countRow}>
              <Text
                style={[textStyles['metric-md'], { color: p.ink, fontVariant: ['tabular-nums'] }]}
              >
                {trainerRemaining}
              </Text>
              <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
                {t('subscriptions.ofLimitLeft', { limit: trainerLimit })}
              </Text>
            </View>
            <View style={styles.meter} accessibilityElementsHidden>
              {Array.from({ length: trainerSegments }, (_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.segment,
                    { backgroundColor: idx < trainerLitSegments ? p.brand : p['surface-300'] },
                  ]}
                />
              ))}
            </View>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('subscriptions.trainerLifetimeAllowance')}
            </Text>
          </>
        ) : (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {t('subscriptions.noFreeTrainerMessagesIncluded')}
          </Text>
        )}
      </View>

      <SubscriptionFeedback notice={sub.statusNotice} error={sub.mutationError} />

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

  if (!sub.subscription) return null;
  return sub.subscription.is_premium ? (
    <PremiumPlanCard data={sub.subscription} sub={sub} />
  ) : (
    <FreePlanCard data={sub.subscription} sub={sub} />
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
  dividerSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing['space-3'],
    gap: spacing['space-2'],
  },
  dividerRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing['space-3'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
});
