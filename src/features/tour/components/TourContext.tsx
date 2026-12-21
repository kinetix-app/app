import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Dimensions } from 'react-native';
import { useOptionalSubscription } from '@/features/subscriptions';
import {
  practiceViewForStage,
  type PracticeView,
  type TargetRect,
  type TourStage,
  type TourTargetId,
} from '../types';

type MeasureFn = () => Promise<TargetRect | null>;

export type TourController = {
  stage: TourStage;
  isActive: boolean;
  isReplay: boolean;
  activeTarget: TourTargetId | null;
  practiceView: PracticeView;
  targetRect: TargetRect | null;
  startTour: (replay?: boolean) => void;
  startWelcome: (replay?: boolean) => void;
  skipTour: () => void;
  finishTour: () => void;
  goBack: () => void;
  handleTargetPress: (target: TourTargetId) => boolean;
  continueFromSampleResult: () => void;
  continueFromSampleTrainer: () => void;
  registerTarget: (id: TourTargetId, measure: MeasureFn) => () => void;
  remeasureActiveTarget: () => void;
  setFeedHasFindFriendsButton: (present: boolean) => void;
};

const TourContext = createContext<TourController | null>(null);

export function useOptionalTour() {
  return useContext(TourContext);
}

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('TourProvider is missing.');
  return ctx;
}

export function TourProvider({
  canAutoOffer,
  onNavigateTab,
  children,
}: React.PropsWithChildren<{
  /** True only on Feed when no pending invitation or active workout would be interrupted. */
  canAutoOffer: boolean;
  onNavigateTab: (tab: 'home' | 'workout' | 'league') => void;
}>) {
  const subscription = useOptionalSubscription();
  const [stage, setStage] = useState<TourStage>('idle');
  const [isReplay, setIsReplay] = useState(false);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [feedHasFindFriends, setFeedHasFindFriends] = useState(true);
  const [offeredAccountId, setOfferedAccountId] = useState<number | null>(null);
  const targetsRef = useRef<Map<TourTargetId, MeasureFn>>(new Map());

  const accountId = subscription?.accountId ?? null;
  const tourStatus = subscription?.subscription?.tour.status;

  // Reset offer guard and local state when account changes.
  const [trackedAccountId, setTrackedAccountId] = useState<number | null>(accountId);
  if (accountId !== trackedAccountId) {
    setTrackedAccountId(accountId);
    setStage('idle');
    setIsReplay(false);
    setTargetRect(null);
    setOfferedAccountId(null);
  }

  // Offer the tour automatically on the first Feed visit after setup, once per account.
  if (
    accountId !== null &&
    tourStatus === 'pending' &&
    canAutoOffer &&
    stage === 'idle' &&
    offeredAccountId !== accountId
  ) {
    setOfferedAccountId(accountId);
    setIsReplay(false);
    setStage('welcome');
  }

  const activeTarget = useMemo<TourTargetId | null>(() => {
    switch (stage) {
      case 'step-plus':
        return 'plus';
      case 'step-record':
        return 'record';
      case 'step-trainer':
        return 'trainer';
      case 'step-friends':
        return feedHasFindFriends ? 'friends' : 'profile';
      case 'step-workout':
        return 'workout';
      case 'step-jams':
        return 'jams';
      case 'step-league':
        return 'league';
      case 'step-finish':
        return 'finish';
      default:
        return null;
    }
  }, [stage, feedHasFindFriends]);

  const measureActive = useCallback(() => {
    if (!activeTarget) {
      setTargetRect(null);
      return;
    }
    const fn = targetsRef.current.get(activeTarget);
    if (!fn) {
      setTargetRect(null);
      return;
    }
    void fn().then((rect) => {
      if (rect && rect.width > 0 && rect.height > 0) {
        setTargetRect(rect);
      }
    });
  }, [activeTarget]);

  // Re-measure target when step changes or viewport resizes.
  useEffect(() => {
    if (!activeTarget) return;
    const t1 = setTimeout(measureActive, 60);
    const t2 = setTimeout(measureActive, 240);
    const sub = Dimensions.addEventListener('change', measureActive);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      sub.remove();
    };
  }, [activeTarget, measureActive]);

  const registerTarget = useCallback(
    (id: TourTargetId, measure: MeasureFn) => {
      targetsRef.current.set(id, measure);
      if (id === activeTarget) {
        setTimeout(() => {
          void measure().then((rect) => {
            if (rect && rect.width > 0 && rect.height > 0) setTargetRect(rect);
          });
        }, 40);
      }
      return () => {
        if (targetsRef.current.get(id) === measure) {
          targetsRef.current.delete(id);
        }
      };
    },
    [activeTarget],
  );

  const startWelcome = useCallback(
    (replay = false) => {
      setIsReplay(replay);
      onNavigateTab('home');
      setStage('welcome');
    },
    [onNavigateTab],
  );

  const startTour = useCallback(
    (replay = false) => {
      setIsReplay(replay);
      onNavigateTab('home');
      setStage('step-plus');
    },
    [onNavigateTab],
  );

  const skipTour = useCallback(() => {
    const replay = isReplay;
    setStage('idle');
    setTargetRect(null);
    setIsReplay(false);
    if (!replay && subscription?.subscription?.tour.status === 'pending') {
      void subscription.setTourStatus('dismissed');
    }
    onNavigateTab('home');
  }, [isReplay, subscription, onNavigateTab]);

  const finishTour = useCallback(() => {
    setStage('idle');
    setTargetRect(null);
    setIsReplay(false);
    if (subscription?.subscription?.tour.status !== 'completed') {
      void subscription?.setTourStatus('completed');
    }
    onNavigateTab('home');
  }, [subscription, onNavigateTab]);

  const goBack = useCallback(() => {
    switch (stage) {
      case 'welcome':
      case 'step-plus':
        skipTour();
        break;
      case 'step-record':
        onNavigateTab('home');
        setStage('step-plus');
        break;
      case 'practice-result':
        setStage('step-record');
        break;
      case 'step-trainer':
        setStage('practice-result');
        break;
      case 'practice-trainer':
        onNavigateTab('home');
        setStage('step-trainer');
        break;
      case 'step-friends':
        setStage('practice-trainer');
        break;
      case 'step-workout':
        onNavigateTab('home');
        setStage('step-friends');
        break;
      case 'step-jams':
        setStage('step-workout');
        break;
      case 'step-league':
        onNavigateTab('workout');
        setStage('step-jams');
        break;
      case 'step-finish':
        setStage('step-league');
        break;
      default:
        break;
    }
  }, [stage, skipTour, onNavigateTab]);

  const continueFromSampleResult = useCallback(() => {
    onNavigateTab('home');
    setStage('step-trainer');
  }, [onNavigateTab]);

  const continueFromSampleTrainer = useCallback(() => {
    onNavigateTab('home');
    setStage('step-friends');
  }, [onNavigateTab]);

  const handleTargetPress = useCallback(
    (target: TourTargetId): boolean => {
      if (stage === 'idle' || stage === 'welcome') return false;
      if (stage === 'step-plus' && target === 'plus') {
        setStage('step-record');
        return true;
      }
      if (stage === 'step-record' && target === 'record') {
        setStage('practice-result');
        return true;
      }
      if (stage === 'step-trainer' && target === 'trainer') {
        setStage('practice-trainer');
        return true;
      }
      if (stage === 'step-friends' && (target === 'friends' || target === 'profile')) {
        setStage('step-workout');
        return true;
      }
      if (stage === 'step-workout' && target === 'workout') {
        onNavigateTab('workout');
        setStage('step-jams');
        return true;
      }
      if (stage === 'step-jams' && target === 'jams') {
        setStage('step-league');
        return true;
      }
      if (stage === 'step-league' && target === 'league') {
        onNavigateTab('league');
        setStage('step-finish');
        return true;
      }
      if (stage === 'step-finish' && target === 'finish') {
        finishTour();
        return true;
      }
      return false;
    },
    [stage, onNavigateTab, finishTour],
  );

  const value = useMemo<TourController>(
    () => ({
      stage,
      isActive: stage !== 'idle',
      isReplay,
      activeTarget,
      practiceView: practiceViewForStage(stage),
      targetRect: activeTarget ? targetRect : null,
      startTour,
      startWelcome,
      skipTour,
      finishTour,
      goBack,
      handleTargetPress,
      continueFromSampleResult,
      continueFromSampleTrainer,
      registerTarget,
      remeasureActiveTarget: measureActive,
      setFeedHasFindFriendsButton: setFeedHasFindFriends,
    }),
    [
      stage,
      isReplay,
      activeTarget,
      targetRect,
      startTour,
      startWelcome,
      skipTour,
      finishTour,
      goBack,
      handleTargetPress,
      continueFromSampleResult,
      continueFromSampleTrainer,
      registerTarget,
      measureActive,
    ],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}
