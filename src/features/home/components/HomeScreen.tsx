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

function HomeNavigation({
  account,
  initialTab,
  onAccount,
  finishedSessionId,
  onDismissFinished,
  initialInvitation,
}: HomeNavigationProps) {
  const language = useLanguage();
  const es = language === 'es';
  const accountId = account.id;
  const cache = useQueryClient();
  const [profilePanel, setProfilePanel] = useState<ProfilePanel>('overview');
  const [nutritionOrigin, setNutritionOrigin] = useState<'profile' | 'nutrition'>('profile');
  const [addingFood, setAddingFood] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const loggingOut = useRef(false);
  const p = usePalette();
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
  function select(next: HomeTab) {
    if (next === 'league') void cache.invalidateQueries({ queryKey: ['leagues', accountId] });
    setAddingFood(false);
    setVisited((current) => (current.includes(next) ? current : [...current, next]));
    setTab(next);
  }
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
  /** Opens the Feed's new-post screen with a completed workout selected. */
  function shareWorkout(sessionId: number) {
    setComposeLeagueResult(null);
    setComposeSessionId(sessionId);
    select('home');
  }
  /** Opens the Feed's new-post screen with a saved league round result or penalty preselected. */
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
  const panelActive = tab === 'profile' && (!session.draft || session.draft.minimized);
  function closeProfilePanel() {
    setProfilePanel('overview');
  }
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
          />
        );
    }
  }
  function renderTabContent(item: HomeTab) {
    if (item === 'home')
      return (
        <FeedScreen
          accountId={accountId}
          active={tab === 'home' && (!session.draft || session.draft.minimized)}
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={getTranslation(language)('accountsUi.open_profile')}
              accessibilityHint={friendRequestHint(incomingRequests, language)}
              onPress={showProfile}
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
          }
        />
      );
    if (item === 'profile') return renderProfilePanel();
    if (item === 'league')
      return (
        <LeaguesScreen
          accountId={accountId}
          initialInvitation={initialInvitation}
          active={tab === 'league'}
          onFullScreenChange={setLeagueFullScreen}
          onShareResult={shareLeagueResult}
        />
      );
    if (item === 'workout')
      return (
        <TrainingWorkspace
          accountId={accountId}
          active={tab === 'workout'}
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

  return (
    <View style={{ flex: 1, backgroundColor: p['surface-100'] }}>
      {tab === 'home' && showsBottomBar ? <TrainerChat accountId={accountId} /> : null}
      <SessionHost hideMinimized={!showsBottomBar} reserveMinimizedSpace={showsBottomBar}>
        {visited.map((item) => (
          <View
            key={item}
            style={{ flex: 1, display: tab === item ? 'flex' : 'none' }}
            aria-hidden={tab !== item}
            accessibilityElementsHidden={tab !== item}
            importantForAccessibility={tab !== item ? 'no-hide-descendants' : 'auto'}
          >
            <ScreenHeaderAction.Provider value={item === 'home' ? homeHeaderAction : null}>
              {renderTabContent(item)}
            </ScreenHeaderAction.Provider>
          </View>
        ))}
      </SessionHost>
      {showsBottomBar ? (
        <BottomBar
          tab={tab}
          onSelect={select}
          canStart={session.ready && !session.pending && !session.storageError && !session.draft}
          onStart={() => session.start()}
        />
      ) : null}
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
