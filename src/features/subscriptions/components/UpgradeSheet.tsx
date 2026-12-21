import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { Badge } from '@/components/Badge';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { formatEuroPrice, formatResetLabel } from '../format';
import type { Subscription } from '../schemas';

const HERO_ART_SIZE = 132;

export function UpgradeSheet({
  visible,
  subscription,
  pending,
  error,
  onActivate,
  onDismiss,
}: Readonly<{
  visible: boolean;
  subscription: Subscription | undefined;
  pending: boolean;
  error: string;
  onActivate: () => void;
  onDismiss: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);

  if (!visible || !subscription) return null;

  const limit = subscription.form_checks.limit ?? 0;
  const remaining = subscription.form_checks.remaining ?? 0;
  const price = formatEuroPrice(subscription.premium_price_eur, language);
  const days = subscription.billing_period_days;
  const resetText = formatResetLabel(subscription.form_checks.resets_at, days, language);

  const heading =
    remaining > 0 ? t('subscriptions.upgradeTitleAvailable') : t('subscriptions.upgradeTitleEmpty');
  const subtitle =
    limit > 0
      ? t('subscriptions.upgradeAllowanceLine', { remaining, limit, reset: resetText })
      : t('subscriptions.upgradeNoFreeChecks');

  const benefits = [
    t('subscriptions.benefitUnlimitedChecks'),
    t('subscriptions.benefitUnlimitedTrainer'),
    t('subscriptions.benefitRepFeedback'),
    t('subscriptions.benefitCancelAnytime'),
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={pending ? undefined : onDismiss}
    >
      <View style={[styles.scrim, { backgroundColor: p.scrim }]}>
        <SafeAreaView
          edges={['bottom']}
          accessibilityViewIsModal
          accessibilityLabel={t('subscriptions.premiumTitle')}
          testID="upgrade-sheet"
          style={[
            styles.sheet,
            { backgroundColor: p['surface-200'], borderColor: p['line-strong'] },
          ]}
        >
          <ScrollView contentContainerStyle={styles.sheetContent} bounces={false}>
            <View style={[styles.heroBanner, { backgroundColor: p['brand-soft'] }]}>
              <View style={styles.heroText}>
                <Badge label={t('subscriptions.premiumTitle')} icon="star" tone="brand" />
                <Text accessibilityRole="header" style={[textStyles['title-lg'], { color: p.ink }]}>
                  {heading}
                </Text>
              </View>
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
            </View>

            <View style={styles.body}>
              <Text style={[textStyles.body, { color: p['ink-muted'] }]}>{subtitle}</Text>

              <View style={styles.benefits}>
                {benefits.map((item) => (
                  <View key={item} style={styles.benefitRow}>
                    <Ionicons name="checkmark" size={18} color={p['brand-ink']} />
                    <Text style={[textStyles.body, { color: p.ink, flex: 1 }]}>{item}</Text>
                  </View>
                ))}
              </View>

              <View style={[styles.priceBox, { backgroundColor: p['surface-300'] }]}>
                <Text style={[textStyles['title-md'], { color: p.ink, textAlign: 'center' }]}>
                  {t('subscriptions.pricePerPeriod', { price, days })}
                </Text>
                <Text
                  style={[textStyles['body-sm'], { color: p['ink-muted'], textAlign: 'center' }]}
                >
                  {t('subscriptions.mockNoCharge')}
                </Text>
              </View>

              {error ? (
                <Text
                  accessibilityRole="alert"
                  style={[textStyles['body-sm'], { color: p.danger }]}
                >
                  {error}
                </Text>
              ) : null}

              <View style={styles.actions}>
                <AppAction
                  testID="upgrade-activate-button"
                  variant="primary"
                  label={
                    pending
                      ? t('subscriptions.activating')
                      : t('subscriptions.activatePremiumAction')
                  }
                  disabled={pending}
                  onPress={onActivate}
                />
                <Pressable
                  testID="upgrade-dismiss-button"
                  accessibilityRole="button"
                  accessibilityLabel={t('subscriptions.notNow')}
                  disabled={pending}
                  onPress={onDismiss}
                  style={({ pressed }) => [styles.dismissButton, { opacity: pressed ? 0.65 : 1 }]}
                >
                  <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
                    {t('subscriptions.notNow')}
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
  sheetContent: {
    paddingBottom: spacing['space-4'],
  },
  heroBanner: {
    minHeight: HERO_ART_SIZE,
    paddingLeft: spacing['space-5'],
    paddingVertical: spacing['space-4'],
    paddingRight: HERO_ART_SIZE,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroText: {
    gap: spacing['space-2'],
  },
  artFrame: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: HERO_ART_SIZE,
    height: HERO_ART_SIZE,
    overflow: 'hidden',
  },
  artSprite: {
    width: HERO_ART_SIZE * 2,
    height: HERO_ART_SIZE * 2,
    left: -HERO_ART_SIZE,
    top: 0,
  },
  body: {
    paddingHorizontal: spacing['space-5'],
    paddingTop: spacing['space-4'],
    gap: spacing['space-3'],
  },
  benefits: {
    gap: spacing['space-2'],
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
  priceBox: {
    borderRadius: radii['radius-md'],
    padding: spacing['space-3'],
    gap: spacing['space-1'],
  },
  actions: {
    gap: spacing['space-2'],
    marginTop: spacing['space-1'],
  },
  dismissButton: {
    minHeight: sizes['tap-min'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
