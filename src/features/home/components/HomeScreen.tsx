import { getTranslation } from '@/i18n/catalog';
import { LanguageProvider, useLanguage, type Language } from '@/i18n/Language';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { PrivateQueryProvider } from '@/providers/PrivateQueryProvider';
import { NutritionDiaryScreen, NutritionGoalEditor } from '@/features/nutrition';
import {
  SessionHost,
  SessionProvider,
  TrainingWorkspace,
  WorkoutHistory,
  useSession,
} from '@/features/training';
import { getAccount, type Account } from '@/features/accounts/api';
import { measurementKey, targetKey } from '@/features/accounts/progressApi';
import {
  ProfileAvatar,
  ProfileEditor,
  ActivityEditor,
  ObjectiveEditor,
  ProfileScreen,
  ProgressScreen,
  type ProfilePanel,
  SetupButton,
} from '@/features/accounts';
import { FeedScreen } from '@/features/feed';
import { TrainerChat } from '@/features/trainer/TrainerChat';
import { NotificationInbox } from '@/features/notifications/Inbox';
import { BrandLoader } from '@/components/BrandLogo';
import { ScreenHeaderAction } from '@/components/ScreenHeader';
import { countLabel } from '@/features/feed/format';
import { FriendsScreen, friendsApi, requestsKey } from '@/features/friends';
import { LeaguesScreen } from '@/features/leagues';
import { PushNotificationsProvider, useOptionalPushNotifications } from '@/features/notifications';
import {
  clearJamLink,
  clearOpenJam,
  pendingJamLink,
  pendingOpenJam,
  subscribeJamLink,
} from '@/features/jams';
import type { ComposeLeagueResult } from '@/features/leagues/schemas';
import { FormCheckProvider } from '@/features/formcheck';
import { SubscriptionProvider } from '@/features/subscriptions';
import {
  PracticeFriendsScreen,
  PracticeJamsScreen,
  PracticeLeagueScreen,
  PracticeResultScreen,
  PracticeTrainerScreen,
  PracticeWorkoutScreen,
  TourOverlay,
  TourProvider,
  TourTarget,
  useTour,
  WelcomeTourModal,
} from '@/features/tour';
import { Button, ui } from '@/features/training/components/ui';
import { SessionWorkoutDetail } from '@/features/training/components/SessionWorkoutDetail';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { sizes, spacing, usePalette } from '@/theme/tokens';
import { BottomBar, type HomeTab } from './BottomBar';

/** Keeps recordings only for sets that still exist in the ongoing workout. */
function FormCheckHost({ accountId, children }: React.PropsWithChildren<{ accountId: number }>) {
  const { draft, ready } = useSession();
  const liveSetIds = useMemo(
    () =>
      ready ? new Set(draft?.exercises.flatMap((slot) => slot.sets.map((set) => set.id))) : null,
    [draft, ready],
  );
  return (
    <FormCheckProvider accountId={accountId} liveSetIds={liveSetIds}>
      {children}
    </FormCheckProvider>
  );
}

type ProfileOrigin = Exclude<HomeTab, 'profile'>;
const profileBackLabels: Record<ProfileOrigin, string> = {
  home: 'Back to feed',
  workout: 'Back to workout',
  nutrition: 'Back to nutrition',
  league: 'Back to leagues',
};

type HomeNavigationProps = Readonly<{
  account: Account;
  initialTab: HomeTab;
  onAccount: (account: Account) => void;
  finishedSessionId: number | null;
  onDismissFinished: () => void;
  initialInvitation?: string;
}>;

function friendRequestHint(count: number, language: Language) {
  if (!count) return undefined;
  return countLabel(
    count,
    getTranslation(language)('accountsUi.new_friend_request'),
    getTranslation(language)('accountsUi.new_friend_requests'),
  );
}

function HomeNavigationContent({
  account,
  tab,
  visited,
  select,
  profilePanel,
  setProfilePanel,
  profileOrigin,
  openProfile,
  showProfile,
  closeProfilePanel,
  nutritionOrigin,
  setNutritionOrigin,
  addingFood,
  setAddingFood,
  signingOut,
  signOutError,
  signOut,
  incomingRequests,
  jamLink,
  handleJamLink,
  openJamId,
  handleOpenJam,
  initialInvitation,
  setLeagueFullScreen,
  setRoutineEditing,
  composerOpen,
  setComposerOpen,
  notificationsOpen,
  setNotificationsOpen,
  composeSessionId,
  setComposeSessionId,
  composeLeagueResult,
  setComposeLeagueResult,
  viewingFinished,
  setViewingFinished,
  finishedSessionId,
  onDismissFinished,
  onAccount,
  showsBottomBar,
  homeHeaderAction,
}: Readonly<{
  account: Account;
  tab: HomeTab;
  visited: HomeTab[];
  select: (next: HomeTab) => void;
  profilePanel: ProfilePanel;
  setProfilePanel: React.Dispatch<React.SetStateAction<ProfilePanel>>;
  profileOrigin: ProfileOrigin;
  openProfile: (panel: ProfilePanel) => void;
  showProfile: () => void;
  closeProfilePanel: () => void;
  nutritionOrigin: 'profile' | 'nutrition';
  setNutritionOrigin: React.Dispatch<React.SetStateAction<'profile' | 'nutrition'>>;
  addingFood: boolean;
  setAddingFood: React.Dispatch<React.SetStateAction<boolean>>;
  signingOut: boolean;
  signOutError: string;
  signOut: () => Promise<void>;
  incomingRequests: number;
  jamLink: string | null;
  handleJamLink: () => void;
  openJamId: number | null;
  handleOpenJam: () => void;
  initialInvitation?: string;
  setLeagueFullScreen: React.Dispatch<React.SetStateAction<boolean>>;
  setRoutineEditing: React.Dispatch<React.SetStateAction<boolean>>;
  composerOpen: boolean;
  setComposerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  notificationsOpen: boolean;
  setNotificationsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  composeSessionId: number | null;
  setComposeSessionId: React.Dispatch<React.SetStateAction<number | null>>;
  composeLeagueResult: ComposeLeagueResult | null;
  setComposeLeagueResult: React.Dispatch<React.SetStateAction<ComposeLeagueResult | null>>;
  viewingFinished: boolean;
  setViewingFinished: React.Dispatch<React.SetStateAction<boolean>>;
  finishedSessionId: number | null;
  onDismissFinished: () => void;
  onAccount: (account: Account) => void;
  showsBottomBar: boolean;
  homeHeaderAction: React.ReactElement;
}>) {
  const language = useLanguage();
  const es = language === 'es';
  const accountId = account.id;
  const cache = useQueryClient();
  const p = usePalette();
  const session = useSession();
  const tour = useTour();

  function shareWorkout(sessionId: number) {
    setComposeLeagueResult(null);
    setComposeSessionId(sessionId);
    select('home');
  }
  function shareLeagueResult(draft: ComposeLeagueResult) {
    setComposeSessionId(null);
    setComposeLeagueResult(draft);
    select('home');
  }
  function shareFinishedWorkout(sessionId: number) {
    setViewingFinished(false);
    shareWorkout(sessionId);
    onDismissFinished();
  }

  const panelActive =
    tab === 'profile' && (!session.draft || session.draft.minimized) && !tour.isActive;
  useHardwareBack(
    () => {
      if (profilePanel === 'progress') closeProfilePanel();
      else select(profileOrigin);
      return true;
    },
    panelActive && (profilePanel === 'progress' || profilePanel === 'overview'),
  );

  function renderProfilePanel() {
    switch (profilePanel) {
      case 'activity':
        return (
          <ActivityEditor
            account={account}
            active={panelActive}
            onSaved={(next) => {
              onAccount(next);
              void cache.invalidateQueries({
                queryKey: ['nutrition', accountId, 'recommendation'],
              });
              setProfilePanel('overview');
            }}
            onCancel={closeProfilePanel}
          />
        );
      case 'profile':
        return (
          <ProfileEditor
            mode="edit"
            account={account}
            active={panelActive}
            onSaved={(next) => {
              onAccount(next);
              void cache.invalidateQueries({ queryKey: measurementKey(accountId) });
              setProfilePanel('overview');
            }}
            onCancel={() => setProfilePanel('overview')}
          />
        );
      case 'objective':
        return (
          <ObjectiveEditor
            accountId={accountId}
            active={panelActive}
            onSaved={(next) => {
              onAccount(next);
              void cache.invalidateQueries({ queryKey: targetKey(accountId) });
              setProfilePanel('overview');
            }}
            onCancel={() => setProfilePanel('overview')}
          />
        );
      case 'nutrition':
        return (
          <NutritionGoalEditor
            accountId={accountId}
            active={panelActive}
            onClose={() => {
              setProfilePanel('overview');
              if (nutritionOrigin === 'nutrition') select('nutrition');
            }}
          />
        );
      case 'history':
        return (
          <WorkoutHistory
            accountId={accountId}
            onClose={closeProfilePanel}
            backLabel={getTranslation(language)('accountsUi.back_to_profile')}
            active={panelActive}
            onShare={shareWorkout}
          />
        );
      case 'progress':
        return <ProgressScreen account={account} onClose={closeProfilePanel} />;
      case 'friends':
        return (
          <FriendsScreen
            accountId={accountId}
            onClose={closeProfilePanel}
            active={panelActive}
            initialTab={incomingRequests ? 'requests' : 'friends'}
          />
        );
      default:
        return (
          <ProfileScreen
            account={account}
            onOpen={openProfile}
            onBack={() => select(profileOrigin)}
            backLabel={
              es
                ? (
                    {
                      home: 'Volver a inicio',
                      workout: 'Volver al entrenamiento',
                      nutrition: 'Volver a nutrición',
                      league: 'Volver a ligas',
                    } as const
                  )[profileOrigin]
                : profileBackLabels[profileOrigin]
            }
            onSignOut={() => {
              void signOut();
            }}
            signingOut={signingOut}
            signOutError={signOutError}
            friendRequests={incomingRequests}
            onReplayTour={() => {
              setProfilePanel('overview');
              tour.startWelcome(true);
            }}
          />
        );
    }
  }

  function renderTabContent(item: HomeTab) {
    if (item === 'home')
      return (
        <FeedScreen
          accountId={accountId}
          active={tab === 'home' && (!session.draft || session.draft.minimized) && !tour.isActive}
          workoutActions={{
            activeDraft: Boolean(session.draft),
            expandedDraft: Boolean(session.draft && !session.draft.minimized),
            available: session.ready && !session.pending && !session.storageError,
            start: session.startShared,
            resume: () => session.change((value) => ({ ...value, minimized: false })),
          }}
          composeSessionId={composeSessionId}
          composeLeagueResult={composeLeagueResult}
          onComposeClosed={() => {
            setComposeSessionId(null);
            setComposeLeagueResult(null);
          }}
          onComposerOpenChange={setComposerOpen}
          onFindFriends={() => openProfile('friends')}
          profileButton={
            <TourTarget id="profile" borderRadius={sizes['tap-min'] / 2}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={getTranslation(language)('accountsUi.open_profile')}
                accessibilityHint={friendRequestHint(incomingRequests, language)}
                onPress={() => {
                  if (tour.handleTargetPress('profile')) return;
                  showProfile();
                }}
                hitSlop={spacing['space-1']}
                style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
              >
                <ProfileAvatar account={account} size={sizes['tap-min']} compact />
                {incomingRequests ? (
                  <View
                    testID="friend-request-badge"
                    style={{
                      position: 'absolute',
                      top: 0,
                      right: 0,
                      width: 14,
                      height: 14,
                      borderRadius: 7,
                      borderWidth: 2,
                      borderColor: p['surface-100'],
                      backgroundColor: p.danger,
                    }}
                  />
                ) : null}
              </Pressable>
            </TourTarget>
          }
        />
      );
    if (item === 'profile') return renderProfilePanel();
    if (item === 'league')
      return (
        <LeaguesScreen
          accountId={accountId}
          initialInvitation={initialInvitation}
          active={tab === 'league' && !tour.isActive}
          onFullScreenChange={setLeagueFullScreen}
          onShareResult={shareLeagueResult}
        />
      );
    if (item === 'workout')
      return (
        <TrainingWorkspace
          accountId={accountId}
          active={tab === 'workout' && !tour.isActive}
          onEditingChange={setRoutineEditing}
          jamLink={jamLink}
          onJamLinkHandled={handleJamLink}
          openJamId={openJamId}
          onJamOpened={handleOpenJam}
        />
      );
    return (
      <NutritionDiaryScreen
        accountId={accountId}
        onAddFoodOpenChange={setAddingFood}
        onEditGoal={() => {
          openProfile('nutrition');
          setNutritionOrigin('nutrition');
        }}
      />
    );
  }

  function renderPracticeScreen() {
    switch (tour.practiceView) {
      case 'workout':
        return <PracticeWorkoutScreen />;
      case 'result':
        return <PracticeResultScreen />;
      case 'trainer':
        return <PracticeTrainerScreen />;
      case 'friends':
        return <PracticeFriendsScreen />;
      case 'jams':
        return <PracticeJamsScreen />;
      case 'league':
        return <PracticeLeagueScreen />;
      default:
        return null;
    }
  }

  const practiceShowsBottomBar =
    tour.practiceView === 'friends' ||
    tour.practiceView === 'jams' ||
    tour.practiceView === 'league';
  const effectiveShowsBottomBar = tour.practiceView ? practiceShowsBottomBar : showsBottomBar;
  const hideTrainerForTour =
    tour.stage === 'welcome' ||
    tour.stage === 'step-plus' ||
    tour.stage === 'step-record' ||
    tour.stage === 'practice-result' ||
    Boolean(tour.practiceView);
  const showTrainerBubble = tab === 'home' && effectiveShowsBottomBar && !hideTrainerForTour;

  return (
    <View style={{ flex: 1, backgroundColor: p['surface-100'] }}>
      <View style={{ flex: 1, display: tour.practiceView ? 'none' : 'flex' }}>
        <SessionHost
          hideMinimized={!effectiveShowsBottomBar || tour.isActive}
          reserveMinimizedSpace={effectiveShowsBottomBar && !tour.isActive}
        >
          {visited.map((item) => (
            <View
              key={item}
              style={{ flex: 1, display: tab === item ? 'flex' : 'none' }}
              aria-hidden={tab !== item || Boolean(tour.practiceView)}
              accessibilityElementsHidden={tab !== item || Boolean(tour.practiceView)}
              importantForAccessibility={
                tab !== item || Boolean(tour.practiceView) ? 'no-hide-descendants' : 'auto'
              }
            >
              <ScreenHeaderAction.Provider value={item === 'home' ? homeHeaderAction : null}>
                {renderTabContent(item)}
              </ScreenHeaderAction.Provider>
            </View>
          ))}
          {showTrainerBubble ? (
            <TrainerChat accountId={accountId} bottomOffset={spacing['space-4']} />
          ) : null}
        </SessionHost>
      </View>
      {tour.practiceView ? <View style={{ flex: 1 }}>{renderPracticeScreen()}</View> : null}
      {effectiveShowsBottomBar ? (
        <BottomBar
          tab={tab}
          onSelect={select}
          canStart={session.ready && !session.pending && !session.storageError && !session.draft}
          onStart={() => session.start()}
        />
      ) : null}
      <WelcomeTourModal />
      <TourOverlay />
      <Modal
        visible={finishedSessionId !== null && !session.draft}
        transparent
        animationType="fade"
        onRequestClose={viewingFinished ? () => setViewingFinished(false) : onDismissFinished}
      >
        {viewingFinished && finishedSessionId !== null ? (
          <SessionWorkoutDetail
            accountId={accountId}
            sessionId={finishedSessionId}
            backLabel={getTranslation(language)('accountsUi.back_to_workout_saved')}
            onBack={() => setViewingFinished(false)}
            showShare
            onShare={shareFinishedWorkout}
          />
        ) : null}
        {!viewingFinished && finishedSessionId !== null ? (
          <View
            style={{
              flex: 1,
              justifyContent: 'center',
              alignItems: 'center',
              padding: spacing['space-6'],
              backgroundColor: p.scrim,
            }}
          >
            <View
              accessibilityViewIsModal
              style={[ui.card, { backgroundColor: p['surface-200'], width: '100%', maxWidth: 420 }]}
            >
              <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
                {getTranslation(language)('accountsUi.workout_saved')}
              </Text>
              <Button
                title={getTranslation(language)('accountsUi.view_workout')}
                onPress={() => setViewingFinished(true)}
              />
              <Button
                title={getTranslation(language)('accountsUi.not_now')}
                secondary
                onPress={onDismissFinished}
              />
            </View>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

function HomeNavigation({
  account,
  initialTab,
  onAccount,
  finishedSessionId,
  onDismissFinished,
  initialInvitation,
}: HomeNavigationProps) {
  const language = useLanguage();
  const accountId = account.id;
  const cache = useQueryClient();
  const [profilePanel, setProfilePanel] = useState<ProfilePanel>('overview');
  const [nutritionOrigin, setNutritionOrigin] = useState<'profile' | 'nutrition'>('profile');
  const [addingFood, setAddingFood] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const loggingOut = useRef(false);
  const session = useSession();
  const pushNotifications = useOptionalPushNotifications();
  const [tab, setTab] = useState<HomeTab>(initialTab);
  const [routineEditing, setRoutineEditing] = useState(false);
  // A Jam link or accepted direct Jam invitation opens on the Workout tab.
  const jamLink = useSyncExternalStore(subscribeJamLink, pendingJamLink, pendingJamLink);
  const openJamId = useSyncExternalStore(subscribeJamLink, pendingOpenJam, pendingOpenJam);
  const handleJamLink = useCallback(() => clearJamLink(), []);
  const handleOpenJam = useCallback(() => clearOpenJam(), []);
  // Pending requests drive the Profile badge; refreshed periodically while signed in.
  const requests = useQuery({
    queryKey: requestsKey(accountId),
    queryFn: ({ signal }) => friendsApi.requests(signal),
    refetchInterval: 60000,
  });
  const incomingRequests = requests.data?.incoming.length ?? 0;
  const [leagueFullScreen, setLeagueFullScreen] = useState(false);
  const [visited, setVisited] = useState<HomeTab[]>([initialTab]);
  const [profileOrigin, setProfileOrigin] = useState<ProfileOrigin>(
    initialTab === 'profile' ? 'home' : initialTab,
  );
  const select = useCallback(
    (next: HomeTab) => {
      if (next === 'league') void cache.invalidateQueries({ queryKey: ['leagues', accountId] });
      setAddingFood(false);
      setVisited((current) => (current.includes(next) ? current : [...current, next]));
      setTab(next);
    },
    [accountId, cache],
  );
  // Switch to the Workout tab once for each newly opened Jam link or direct Jam target.
  const [openedJamLink, setOpenedJamLink] = useState<string | null>(null);
  if (jamLink && jamLink !== openedJamLink) {
    setOpenedJamLink(jamLink);
    select('workout');
  }
  const [openedJamId, setOpenedJamId] = useState<number | null>(null);
  if (openJamId !== null && openJamId !== openedJamId) {
    setOpenedJamId(openJamId);
    select('workout');
  }
  if (openJamId === null && openedJamId !== null) {
    setOpenedJamId(null);
  }
  const [composerOpen, setComposerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [composeSessionId, setComposeSessionId] = useState<number | null>(null);
  const [composeLeagueResult, setComposeLeagueResult] = useState<ComposeLeagueResult | null>(null);
  const [viewingFinished, setViewingFinished] = useState(false);

  /** Resumes Profile on its current panel, so unsaved edits survive leaving it. */
  function showProfile() {
    if (tab !== 'profile') setProfileOrigin(tab);
    select('profile');
  }
  function openProfile(panel: ProfilePanel) {
    setProfilePanel(panel);
    if (panel === 'nutrition') setNutritionOrigin('profile');
    showProfile();
  }
  async function signOut() {
    if (loggingOut.current) return;
    loggingOut.current = true;
    setSigningOut(true);
    setSignOutError('');
    try {
      const pushUnregistered = pushNotifications
        ? await pushNotifications.unregisterForSignOut()
        : true;
      const success = pushUnregistered ? await session.signOut() : false;
      if (!success)
        setSignOutError(getTranslation(language)('accountsUi.could_not_sign_out_please_try_again'));
    } catch {
      setSignOutError(getTranslation(language)('accountsUi.could_not_sign_out_please_try_again'));
    } finally {
      loggingOut.current = false;
      setSigningOut(false);
    }
  }
  function closeProfilePanel() {
    setProfilePanel('overview');
  }

  const showsBottomBar =
    tab !== 'profile' &&
    !addingFood &&
    !notificationsOpen &&
    (tab !== 'home' ||
      (!composerOpen && composeSessionId === null && composeLeagueResult === null)) &&
    (tab !== 'workout' || !routineEditing) &&
    (tab !== 'league' || !leagueFullScreen);

  const homeHeaderAction = useMemo(
    () => <NotificationInbox accountId={accountId} onVisibleChange={setNotificationsOpen} />,
    [accountId],
  );

  // Never interrupt a pending invitation, an active workout, composer, notifications, or finished modal.
  const canAutoOfferTour =
    tab === 'home' &&
    session.ready &&
    !session.draft &&
    !initialInvitation &&
    !jamLink &&
    openJamId === null &&
    !composerOpen &&
    !notificationsOpen &&
    composeSessionId === null &&
    composeLeagueResult === null &&
    finishedSessionId === null;

  return (
    <TourProvider canAutoOffer={canAutoOfferTour} onNavigateTab={select}>
      <HomeNavigationContent
        account={account}
        tab={tab}
        visited={visited}
        select={select}
        profilePanel={profilePanel}
        setProfilePanel={setProfilePanel}
        profileOrigin={profileOrigin}
        openProfile={openProfile}
        showProfile={showProfile}
        closeProfilePanel={closeProfilePanel}
        nutritionOrigin={nutritionOrigin}
        setNutritionOrigin={setNutritionOrigin}
        addingFood={addingFood}
        setAddingFood={setAddingFood}
        signingOut={signingOut}
        signOutError={signOutError}
        signOut={signOut}
        incomingRequests={incomingRequests}
        jamLink={jamLink}
        handleJamLink={handleJamLink}
        openJamId={openJamId}
        handleOpenJam={handleOpenJam}
        initialInvitation={initialInvitation}
        setLeagueFullScreen={setLeagueFullScreen}
        setRoutineEditing={setRoutineEditing}
        composerOpen={composerOpen}
        setComposerOpen={setComposerOpen}
        notificationsOpen={notificationsOpen}
        setNotificationsOpen={setNotificationsOpen}
        composeSessionId={composeSessionId}
        setComposeSessionId={setComposeSessionId}
        composeLeagueResult={composeLeagueResult}
        setComposeLeagueResult={setComposeLeagueResult}
        viewingFinished={viewingFinished}
        setViewingFinished={setViewingFinished}
        finishedSessionId={finishedSessionId}
        onDismissFinished={onDismissFinished}
        onAccount={onAccount}
        showsBottomBar={showsBottomBar}
        homeHeaderAction={homeHeaderAction}
      />
    </TourProvider>
  );
}

type AccountGateProps = Readonly<{
  accountId: number;
  onSignOut: () => void;
  initialTab: HomeTab;
  initialAccount?: Account;
  initialInvitation?: string;
}>;

function AccountGate({
  accountId,
  onSignOut,
  initialTab,
  initialAccount,
  initialInvitation,
}: AccountGateProps) {
  const p = usePalette();
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ['accounts', accountId, 'me'],
    queryFn: ({ signal }) => getAccount(undefined, signal),
    initialData: initialAccount,
  });
  useEffect(() => {
    if (!initialAccount) return;
    const queryKey = ['accounts', accountId, 'me'];
    // initialData only seeds a new query. A fresh authenticated response must also
    // replace an existing entry, including after session refresh or Fast Refresh.
    void cache.cancelQueries({ queryKey, exact: true });
    cache.setQueryData(queryKey, initialAccount);
  }, [accountId, cache, initialAccount]);
  const [finishedSessionId, setFinishedSessionId] = useState<number | null>(null);
  const [nutritionSetupPending, setNutritionSetupPending] = useState(false);
  function saved(account: Account) {
    cache.setQueryData(['accounts', accountId, 'me'], account);
  }
  if (!query.data)
    return (
      <View
        style={{
          flex: 1,
          padding: spacing['space-6'],
          gap: spacing['space-4'],
          justifyContent: 'center',
          backgroundColor: p['surface-100'],
        }}
      >
        {query.isPending ? (
          <BrandLoader accessibilityLabel="Loading account setup" />
        ) : (
          <>
            <Text accessibilityRole="alert" style={{ color: p.danger }}>
              Could not load your account setup.
            </Text>
            <SetupButton
              title="Retry"
              onPress={() => {
                void query.refetch();
              }}
            />
          </>
        )}
        <SetupButton title="Sign out" secondary onPress={onSignOut} />
      </View>
    );
  const account = query.data;
  if (account.onboarding.required)
    return !account.onboarding.profile_complete ? (
      <LanguageProvider language={account.profile.language ?? 'en'}>
        <ProfileEditor account={account} onSaved={saved} />
      </LanguageProvider>
    ) : (
      <LanguageProvider language={account.profile.language ?? 'en'}>
        <ObjectiveEditor
          accountId={accountId}
          onSaved={(next) => {
            saved(next);
            setNutritionSetupPending(true);
          }}
        />
      </LanguageProvider>
    );
  if (nutritionSetupPending)
    return (
      <LanguageProvider language={account.profile.language ?? 'en'}>
        <NutritionGoalEditor
          accountId={accountId}
          onboarding
          onClose={() => setNutritionSetupPending(false)}
        />
      </LanguageProvider>
    );
  return (
    <LanguageProvider language={account.profile.language ?? 'en'}>
      <SubscriptionProvider accountId={accountId}>
        <SessionProvider
          accountId={accountId}
          onSignOut={onSignOut}
          onFinished={setFinishedSessionId}
        >
          <PushNotificationsProvider accountId={accountId}>
            <FormCheckHost accountId={accountId}>
              <HomeNavigation
                account={account}
                initialTab={initialTab}
                initialInvitation={initialInvitation}
                onAccount={saved}
                finishedSessionId={finishedSessionId}
                onDismissFinished={() => setFinishedSessionId(null)}
              />
            </FormCheckHost>
          </PushNotificationsProvider>
        </SessionProvider>
      </SubscriptionProvider>
    </LanguageProvider>
  );
}
type PrivateHomeProps = Readonly<{
  accountId: number;
  onSignOut: () => void;
  initialTab: HomeTab;
  initialAccount?: Account;
  initialInvitation?: string;
}>;

function PrivateHome(props: PrivateHomeProps) {
  return (
    <PrivateQueryProvider>
      <StatusBar style="auto" />
      <AccountGate {...props} />
    </PrivateQueryProvider>
  );
}

/** Account changes discard every private query, form and navigation state. */
type HomeScreenProps = Readonly<{
  accountId: number;
  onSignOut: () => void;
  initialTab?: HomeTab;
  initialAccount?: Account;
  initialInvitation?: string;
}>;

export function HomeScreen({
  accountId,
  onSignOut,
  initialTab = 'home',
  initialAccount,
  initialInvitation,
}: HomeScreenProps) {
  return (
    <PrivateHome
      key={accountId}
      accountId={accountId}
      onSignOut={onSignOut}
      initialTab={initialTab}
      initialAccount={initialAccount}
      initialInvitation={initialInvitation}
    />
  );
}
