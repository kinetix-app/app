import { Feather } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { getAuthMode } from '@/config/environment';
import { getTranslation } from '@/i18n/catalog';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage, type Language } from '@/i18n/Language';
import { PageHeader } from '@/components/PageHeader';
import { countLabel } from '@/features/feed/format';
import { useOptionalPushNotifications } from '@/features/notifications';
import { PlanTierBadge, ProfileSubscriptionCard } from '@/features/subscriptions';
import { TrainerChat } from '@/features/trainer/TrainerChat';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { getObjective } from '../api';
import { profileDefaults } from '../profileForm';
import type { Account } from '../schemas';
import { objectiveOptions } from './ObjectiveEditor';
import { activityOptions } from './ProfileEditor';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfileRow } from './ProfileRows';
import { setupStyles as s } from './SetupUI';

export type ProfilePanel =
  | 'overview'
  | 'profile'
  | 'objective'
  | 'nutrition'
  | 'activity'
  | 'progress'
  | 'history'
  | 'friends';
export function ProfileScreen({
  account,
  onOpen,
  onBack,
  backLabel,
  onSignOut,
  signingOut,
  signOutError,
  friendRequests = 0,
  onReplayTour,
}: Readonly<{
  account: Account;
  onOpen: (panel: ProfilePanel) => void;
  onBack: () => void;
  backLabel: string;
  onSignOut: () => void;
  signingOut: boolean;
  signOutError: string;
  /** Incoming friend requests, shown on the Friends row. */
  friendRequests?: number;
  /** Replays the first-run guided product tour without modifying real account data. */
  onReplayTour?: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const push = useOptionalPushNotifications();
  const objective = useQuery({
    queryKey: ['accounts', account.id, 'objective'],
    queryFn: ({ signal }) => getObjective(signal),
  });
  const goalOption = objectiveOptions.find((item) => item.value === objective.data?.objective);
  const goal = es ? goalOption?.labelEs : goalOption?.label;
  const activity = activityOptions.find((item) => item.value === account.profile.activity_level);
  const { imperial, details } = profileSummary(account, language);
  const activityLabel = es ? activity?.labelEs : activity?.label;
  const friendDetail = friendRequests
    ? countLabel(
        friendRequests,
        getTranslation(language)('accountsUi.new_request'),
        getTranslation(language)('accountsUi.new_requests'),
      )
    : getTranslation(language)('accountsUi.your_friends_requests_and_people_search');
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[s.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={getTranslation(language)('accountsUi.profile')}
        onBack={onBack}
        backLabel={backLabel}
        navigationLabel={getTranslation(language)('accountsUi.back')}
      />
      <ScrollView
        contentContainerStyle={[
          s.content,
          { paddingTop: spacing['space-4'], gap: spacing['space-4'] },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-4'] }}>
          <ProfileAvatar account={account} size={64} />
          <View style={{ flex: 1, gap: spacing['space-1'] }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing['space-2'],
                flexWrap: 'wrap',
              }}
            >
              <Text style={[textStyles['title-md'], { color: p.ink }]}>
                {account.profile.display_name}
              </Text>
              <PlanTierBadge />
            </View>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{details}</Text>
            {account.profile.timezone ? (
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                {account.profile.timezone}
              </Text>
            ) : null}
          </View>
        </View>
        <ProfileSubscriptionCard />
        <TrainerChat
          accountId={account.id}
          renderTrigger={(open) => (
            <View style={{ gap: spacing['space-2'] }}>
              <Text
                accessibilityRole="header"
                style={[textStyles.label, { color: p['ink-muted'] }]}
              >
                {es ? 'Entrenador IA' : 'AI Trainer'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={es ? 'Abrir a Ronnie' : 'Open Ronnie'}
                onPress={open}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing['space-3'],
                  minHeight: sizes['tap-min'],
                  paddingHorizontal: spacing['space-4'],
                  paddingVertical: spacing['space-3'],
                  borderRadius: radii['radius-md'],
                  borderWidth: 1,
                  borderColor: p.brand,
                  backgroundColor: p['brand-soft'],
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <MaterialCommunityIcons name="robot" size={20} color={p['brand-ink']} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[textStyles.body, { color: p['brand-ink'], fontWeight: '600' }]}>
                    Ronnie
                  </Text>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {es
                      ? 'Tu entrenador IA · Analiza tu progreso y resuelve dudas'
                      : 'Your AI coach · Analyze your progress and get straight answers'}
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color={p['brand-ink']} />
              </Pressable>
            </View>
          )}
        />
        <ProfileGroup title={getTranslation(language)('accountsUi.account')}>
          <ProfileRow
            title={getTranslation(language)('accountsUi.edit_profile')}
            detail={
              imperial
                ? getTranslation(language)('accountsUi.imperial_lb_ft_and_in')
                : getTranslation(language)('accountsUi.metric_kg_and_cm')
            }
            icon="user"
            onPress={() => onOpen('profile')}
          />
          {onReplayTour && getAuthMode() !== 'clerk' ? (
            <ProfileRow
              title={getTranslation(language)('tour.replayTour')}
              detail={getTranslation(language)('tour.replayTourDetail')}
              icon="compass"
              onPress={onReplayTour}
            />
          ) : null}
          {push?.supported ? (
            <>
              <ProfileRow
                title={getTranslation(language)('pushNotifications.rowTitle')}
                detail={
                  push.permission === 'granted'
                    ? push.registered
                      ? getTranslation(language)('pushNotifications.statusEnabled')
                      : getTranslation(language)('pushNotifications.statusPendingSetup')
                    : push.permission === 'blocked'
                      ? getTranslation(language)('pushNotifications.statusBlocked')
                      : getTranslation(language)('pushNotifications.statusOff')
                }
                icon="bell"
                disabled={push.pending || push.permission === 'granted'}
                onPress={push.openPrompt}
              />
              {push.registered && getAuthMode() !== 'clerk' ? (
                <ProfileRow
                  title={
                    push.pending
                      ? getTranslation(language)('pushNotifications.sendingTest')
                      : getTranslation(language)('pushNotifications.sendTestTitle')
                  }
                  detail={
                    push.testFeedback ||
                    getTranslation(language)('pushNotifications.sendTestDetail')
                  }
                  icon="send"
                  disabled={push.pending}
                  onPress={() => {
                    void push.sendTestNotification();
                  }}
                />
              ) : null}
            </>
          ) : null}
        </ProfileGroup>
        <ProfileGroup title={getTranslation(language)('accountsUi.your_plan')}>
          <ProfileRow
            title={getTranslation(language)('accountsUi.weekly_activity')}
            detail={
              activityLabel ?? getTranslation(language)('accountsUi.choose_your_activity_level')
            }
            icon="activity"
            onPress={() => onOpen('activity')}
          />
          <ProfileRow
            title={getTranslation(language)('accountsUi.change_objective')}
            detail={
              objective.isPending
                ? getTranslation(language)('accountsUi.loading')
                : (goal ?? getTranslation(language)('accountsUi.objective_unavailable'))
            }
            icon="target"
            onPress={() => onOpen('objective')}
          />
          {objective.isError ? (
            <ProfileRow
              title={getTranslation(language)('accountsUi.retry_objective')}
              icon="refresh-cw"
              onPress={() => {
                void objective.refetch();
              }}
            />
          ) : null}
          <ProfileRow
            title={getTranslation(language)('accountsUi.edit_nutrition_goal')}
            icon="pie-chart"
            onPress={() => onOpen('nutrition')}
          />
        </ProfileGroup>
        <ProfileGroup title={'Social'}>
          <ProfileRow
            title={getTranslation(language)('accountsUi.friends')}
            detail={friendDetail}
            icon="users"
            onPress={() => onOpen('friends')}
          />
        </ProfileGroup>
        <ProfileGroup title={getTranslation(language)('accountsUi.activity')}>
          <ProfileRow
            title={getTranslation(language)('accountsUi.progress')}
            icon="bar-chart-2"
            onPress={() => onOpen('progress')}
          />
          <ProfileRow
            title={getTranslation(language)('accountsUi.training_history')}
            icon="clock"
            onPress={() => onOpen('history')}
          />
        </ProfileGroup>
        <View
          style={{
            backgroundColor: p['surface-200'],
            borderRadius: radii['radius-md'],
            borderWidth: 1,
            borderColor: p.line,
            overflow: 'hidden',
          }}
        >
          <ProfileRow
            title={
              signingOut
                ? getTranslation(language)('accountsUi.signing_out')
                : getTranslation(language)('accountsUi.sign_out')
            }
            icon="log-out"
            onPress={onSignOut}
            disabled={signingOut}
            danger
          />
        </View>
        {signOutError ? (
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {signOutError}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function flattenGroupChildren(children: React.ReactNode): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  React.Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === 'boolean') return;
    if (
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      child.type === React.Fragment
    ) {
      result.push(...flattenGroupChildren(child.props.children));
      return;
    }
    result.push(child);
  });
  return result;
}

function ProfileGroup({ title, children }: React.PropsWithChildren<{ title: string }>) {
  const p = usePalette();
  const items = flattenGroupChildren(children);
  return (
    <View style={{ gap: spacing['space-2'] }}>
      <Text accessibilityRole="header" style={[textStyles.label, { color: p['ink-muted'] }]}>
        {title}
      </Text>
      <View
        style={{
          backgroundColor: p['surface-200'],
          borderRadius: radii['radius-md'],
          borderWidth: 1,
          borderColor: p.line,
          overflow: 'hidden',
        }}
      >
        {items.map((child, index) => (
          <React.Fragment
            key={React.isValidElement(child) && child.key != null ? child.key : index}
          >
            {index > 0 ? (
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: p.line,
                  marginHorizontal: spacing['space-4'],
                }}
              />
            ) : null}
            {child}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

function profileSummary(account: Account, language: Language) {
  const values = profileDefaults(account);
  const imperial = values.measurement_system === 'imperial';
  const heightLabel = imperial
    ? `${values.height_ft} ft ${values.height_in} in`
    : `${values.height_cm} cm`;
  const height = account.profile.height_cm === null ? null : heightLabel;
  const weightUnit = imperial ? 'lb' : 'kg';
  const weight = account.profile.weight_kg === null ? null : `${values.weight} ${weightUnit}`;
  const details = [
    account.profile.age === null
      ? null
      : `${account.profile.age} ${getTranslation(language)('accountsUi.years')}`,
    height,
    weight,
  ]
    .filter(Boolean)
    .join(' · ');
  return { imperial, details };
}
