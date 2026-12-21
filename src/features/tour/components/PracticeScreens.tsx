import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useMemo } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { Badge } from '@/components/Badge';
import { InitialAvatar } from '@/components/InitialAvatar';
import { PageHeader } from '@/components/PageHeader';
import { ScreenHeader, screenContentStyle } from '@/components/ScreenHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TabBar } from '@/components/TabBar';
import { TextField } from '@/components/TextField';
import { ResultScreen } from '@/features/formcheck/components/ResultScreen';
import { LeagueCard, LeagueRankingRow } from '@/features/leagues/components/LeagueUI';
import { FormCheckQuotaBar } from '@/features/subscriptions';
import { SetFields, SetColumnHeaders } from '@/features/training/components/SetFields';
import { ui } from '@/features/training/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import {
  getTourSampleResult,
  TOUR_SAMPLE_FRIENDS,
  TOUR_SAMPLE_JAM_PARTICIPANTS,
  TOUR_SAMPLE_SET,
  TOUR_SAMPLE_STANDINGS,
} from '../sampleFixtures';
import { useTour } from './TourContext';
import { TourTarget } from './TourTarget';

const noop = () => {};
const THUMB_SIZE = 56;

/**
 * Isolated practice workout styled identically to OngoingSession with a supported exercise (Back squat).
 * Never creates a server draft, never requests camera permission, never consumes allowance.
 */
export function PracticeWorkoutScreen() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useTour();

  return (
    <SafeAreaView
      testID="tour-practice-workout"
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <ScrollView contentContainerStyle={[ui.content, { gap: spacing['space-4'] }]}>
        <View style={styles.pullHandleWrap} accessibilityElementsHidden>
          <View style={[styles.pullHandle, { backgroundColor: p['line-strong'] }]} />
        </View>

        <View style={ui.row}>
          <View style={{ flex: 1, gap: spacing['space-1'] }}>
            <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
              {t('tour.sampleWorkoutTitle')}
            </Text>
            <View style={styles.timerRow}>
              <Badge label={t('tour.sampleWorkoutBadge')} tone="brand" />
              <Text
                style={[textStyles.label, { color: p['ink-muted'], fontVariant: ['tabular-nums'] }]}
              >
                00:42
              </Text>
            </View>
          </View>
          <AppAction
            variant="primary"
            compact
            label={t('training.finish_5ad2b2')}
            disabled
            onPress={noop}
          />
        </View>

        <SurfaceCard style={styles.exerciseCard}>
          <View style={[styles.thumbFrame, { backgroundColor: p['brand-soft'] }]}>
            <Image
              source={require('../../../../assets/images/goal-athletes.png')}
              accessible={false}
              style={styles.thumbSprite}
            />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[textStyles['title-md'], { color: p.ink }]}>
              {t('tour.sampleExerciseName')}
            </Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('tour.sampleExerciseSubtitle')}
            </Text>
          </View>
        </SurfaceCard>

        <SetColumnHeaders confirmation />

        <SetFields
          set={TOUR_SAMPLE_SET}
          unit="kg"
          label={t('tour.sampleSetLabel')}
          number={1}
          disabled
          onChange={noop}
          onRemove={noop}
          onConfirm={noop}
        />

        <View style={ui.gap}>
          <TourTarget id="record">
            <AppAction
              testID="tour-record-set-button"
              variant="positive"
              icon="camera-outline"
              label={t('tour.recordSet1')}
              onPress={() => {
                tour.handleTargetPress('record');
              }}
            />
          </TourTarget>
          <FormCheckQuotaBar onUpgrade={noop} />
        </View>

        <Text style={[textStyles.caption, { color: p['ink-muted'], textAlign: 'center' }]}>
          {t('tour.practiceNoSideEffects')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Sample rep-by-rep analysis rendered with the real ResultScreen component.
 * Uses no camera, no pose extraction, and consumes no free form checks.
 */
export function PracticeResultScreen() {
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useTour();
  const view = useMemo(() => getTourSampleResult(language), [language]);

  useHardwareBack(() => {
    tour.goBack();
    return true;
  }, true);

  return (
    <View testID="tour-practice-result" style={ui.screen}>
      <ResultScreen
        view={view}
        exerciseName={t('tour.sampleExerciseName')}
        setNumber={1}
        isDemo
        hasVideo={false}
        onWatchVideo={noop}
        onRecordAgain={noop}
        onDone={tour.continueFromSampleResult}
        customFooter={
          <View style={styles.cardGap}>
            <AppAction
              testID="tour-continue-from-result-button"
              variant="primary"
              label={t('tour.continueTour')}
              onPress={tour.continueFromSampleResult}
            />
            <AppAction
              testID="tour-result-skip-button"
              variant="neutral"
              label={t('tour.skipTour')}
              onPress={tour.skipTour}
            />
          </View>
        }
      />
    </View>
  );
}

/**
 * Isolated sample trAIner coaching preview.
 * Never calls the backend or OpenAI and never consumes free AI trainer messages.
 */
export function PracticeTrainerScreen() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useTour();

  useHardwareBack(() => {
    tour.goBack();
    return true;
  }, true);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      testID="tour-practice-trainer"
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={t('tour.sampleTrainerTitle')}
        subtitle={t('tour.sampleTrainerSubtitle')}
        onBack={tour.goBack}
        backLabel={t('tour.back')}
        navigationLabel={t('navigation.home')}
        leading={
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: radii['radius-pill'],
              backgroundColor: p['brand-soft'],
              borderWidth: 1,
              borderColor: p.brand,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialCommunityIcons name="robot" size={22} color={p.brand} />
          </View>
        }
      />
      <ScrollView contentContainerStyle={[ui.content, { gap: spacing['space-4'] }]}>
        <Badge label={t('tour.sampleWorkoutBadge')} tone="brand" />
        <View
          style={{
            alignSelf: 'flex-end',
            maxWidth: '86%',
            backgroundColor: p.brand,
            borderRadius: radii['radius-lg'],
            borderBottomRightRadius: radii['radius-sm'],
            paddingHorizontal: spacing['space-4'],
            paddingVertical: spacing['space-3'],
          }}
        >
          <Text style={[textStyles.body, { color: p['on-brand'], fontWeight: '600' }]}>
            {t('tour.sampleTrainerQuestion')}
          </Text>
        </View>
        <SurfaceCard style={styles.cardGap}>
          <View style={styles.timerRow}>
            <MaterialCommunityIcons name="robot" size={16} color={p['brand-ink']} />
            <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
              {t('tour.sampleTrainerCoachLabel')}
            </Text>
          </View>
          <Text style={[textStyles.label, { color: p.brand }]}>
            {t('tour.sampleTrainerAssessmentLabel')}
          </Text>
          <Text style={[textStyles.body, { color: p.ink }]}>
            {t('tour.sampleTrainerAssessment')}
          </Text>
          <Text style={[textStyles.label, { color: p.brand }]}>
            {t('tour.sampleTrainerSolutionLabel')}
          </Text>
          <Text style={[textStyles.body, { color: p.ink }]}>{t('tour.sampleTrainerSolution')}</Text>
        </SurfaceCard>
        <Text style={[textStyles.caption, { color: p['ink-muted'], textAlign: 'center' }]}>
          {t('tour.sampleTrainerFootnote')}
        </Text>
        <View style={styles.cardGap}>
          <AppAction
            testID="tour-continue-from-trainer-button"
            variant="primary"
            label={t('tour.continueTour')}
            onPress={tour.continueFromSampleTrainer}
          />
          <AppAction
            testID="tour-trainer-skip-button"
            variant="neutral"
            label={t('tour.skipTour')}
            onPress={tour.skipTour}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Isolated sample Friends screen matching FriendsScreen's real PageHeader, TabBar,
 * search TextField, and SurfaceCard + InitialAvatar rows.
 */
export function PracticeFriendsScreen() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useTour();

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      testID="tour-practice-friends"
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={t('friends.friends')}
        onBack={tour.goBack}
        backLabel={t('tour.back')}
        navigationLabel={t('friends.profile')}
      />
      <View style={styles.tabContainer}>
        <TabBar
          value="find"
          onChange={noop}
          options={[
            { value: 'friends', label: t('friends.friends') },
            { value: 'requests', label: t('friends.requests') },
            { value: 'find', label: t('friends.find') },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={[ui.content, { gap: spacing['space-3'] }]}>
        <TextField
          accessibilityLabel={t('tour.sampleFriendsCardTitle')}
          placeholder={t('tour.sampleFriendsDescription')}
          value=""
          editable={false}
          onChangeText={noop}
        />
        {TOUR_SAMPLE_FRIENDS.map((person) => (
          <SurfaceCard key={person.id} style={styles.personCard}>
            <View style={ui.row}>
              <InitialAvatar name={person.name} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[textStyles['title-md'], { color: p.ink }]}>
                  {person.name}
                </Text>
              </View>
              <Badge label={t('tour.sampleFriendStatus')} tone="brand" />
            </View>
          </SurfaceCard>
        ))}
        <Text style={[textStyles.caption, { color: p['ink-muted'], textAlign: 'center' }]}>
          {t('tour.sampleFriendsFootnote')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Isolated sample Jams screen matching JamsScreen's real PageHeader, Start-a-Jam card,
 * and live Jam card with InitialAvatar participant progress.
 */
export function PracticeJamsScreen() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useTour();

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      testID="tour-practice-jams"
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={t('jams.jams')}
        subtitle={t('jams.jamsExplanation')}
        onBack={tour.goBack}
        backLabel={t('jams.backToWorkouts')}
      />
      <ScrollView contentContainerStyle={[ui.content, { gap: spacing['space-4'] }]}>
        <SurfaceCard style={styles.cardGap}>
          <Text style={[textStyles['title-md'], { color: p.ink }]}>{t('jams.startAJam')}</Text>
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {t('tour.sampleRoutineName')} · {t('tour.sampleExerciseName')}
          </Text>
          <AppAction
            variant="positive"
            icon="link-outline"
            label={t('jams.startAJam')}
            disabled
            onPress={noop}
          />
        </SurfaceCard>

        <SurfaceCard style={styles.cardGap}>
          <Badge label={t('tour.sampleJamBadge')} tone="brand" />
          <Text style={[textStyles['title-md'], { color: p.ink }]}>
            {t('tour.sampleRoutineName')}
          </Text>
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {t('tour.sampleJamDescription')}
          </Text>
          {TOUR_SAMPLE_JAM_PARTICIPANTS.map((member) => (
            <View key={member.id} style={[styles.sampleRow, { borderTopColor: p.line }]}>
              <View style={ui.row}>
                <InitialAvatar name={member.name} size={32} />
                <Text style={[textStyles.body, { color: p.ink }]}>{member.name}</Text>
              </View>
              <Text
                style={[textStyles.label, { color: p['brand-ink'], fontVariant: ['tabular-nums'] }]}
              >
                {t('tour.sampleSetsProgress', {
                  completed: member.completed,
                  total: member.total,
                })}
              </Text>
            </View>
          ))}
          <Text style={[textStyles.caption, { color: p['ink-muted'] }]}>
            {t('tour.sampleJamFootnote')}
          </Text>
        </SurfaceCard>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Isolated sample League standings preview using real ScreenHeader, LeagueCard,
 * and LeagueRankingRow components from the Leagues feature.
 */
export function PracticeLeagueScreen() {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const tour = useTour();

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      testID="tour-practice-league"
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <ScrollView
        contentContainerStyle={[ui.content, screenContentStyle, { gap: spacing['space-4'] }]}
      >
        <ScreenHeader title={t('navigation.league')} />
        <LeagueCard>
          <View style={styles.cardGap}>
            <Badge label={t('tour.sampleLeagueBadge')} tone="brand" />
            <Text style={[textStyles['title-lg'], { color: p.ink }]}>
              {t('tour.sampleLeagueName')}
            </Text>
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {t('tour.sampleLeagueRules')}
            </Text>
            <View style={styles.cardGap}>
              {TOUR_SAMPLE_STANDINGS.map((row) => (
                <LeagueRankingRow
                  key={row.rank}
                  accountId={0}
                  current={Boolean(row.isYou)}
                  row={{
                    position: row.rank,
                    display_name: row.isYou ? t('tour.youLabel') : (row.name ?? ''),
                    score: String(row.points),
                  }}
                />
              ))}
            </View>
          </View>
        </LeagueCard>

        <TourTarget id="finish">
          <AppAction
            testID="tour-finish-button"
            variant="primary"
            label={t('tour.finishTour')}
            onPress={() => {
              tour.handleTargetPress('finish');
            }}
          />
        </TourTarget>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  pullHandleWrap: {
    minHeight: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pullHandle: {
    width: 40,
    height: 4,
    borderRadius: radii['radius-pill'],
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
  exerciseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
  },
  thumbFrame: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: radii['radius-md'],
    overflow: 'hidden',
  },
  thumbSprite: {
    width: THUMB_SIZE * 2,
    height: THUMB_SIZE * 2,
    left: 0,
    top: -THUMB_SIZE,
  },
  tabContainer: {
    paddingHorizontal: spacing['space-4'],
    paddingBottom: spacing['space-2'],
  },
  personCard: {
    paddingVertical: spacing['space-3'],
  },
  cardGap: {
    gap: spacing['space-2'],
  },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing['space-2'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
