import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Modal } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { randomUUID } from 'expo-crypto';
import { FormCheckQuotaBar, UpgradeSheet, useOptionalSubscription } from '@/features/subscriptions';
import { ApiError } from '@/services/apiClient';
import { bundledSpecs } from '../engine';
import { formCheckProfiles, profileById, type FormCheckProfile } from '../profiles';
import type { FormAnalysis, Recording } from '../schemas';
import { buildAnalysisView } from '../view';
import { CannotAssessScreen } from './CannotAssessScreen';
import { ConsentScreen } from './ConsentScreen';
import { useFormCheck } from './FormCheckProvider';
import { RecordScreen } from './RecordScreen';
import { RecordingPlayer } from './RecordingPlayer';
import { ResultScreen } from './ResultScreen';
import { AnalysisFailedScreen, AnalyzingScreen } from './StatusScreens';

const familyProfiles = formCheckProfiles.filter((profile) => !profile.baseProfileId);

type Step = 'record' | 'analyzing' | 'result' | 'video' | 'failed';

type PendingAttempt = {
  attemptId: string;
  recording: Recording;
  analysis?: FormAnalysis;
};

function createAttemptId(): string {
  return randomUUID();
}

/**
 * Full-screen journey for one set: consent (until the camera is allowed), record, analysis,
 * result and the recorded video. Closing it returns to the workout.
 */
export function FormCheckFlow({
  exerciseName,
  profile,
  setId,
  setNumber,
  onClose,
}: Readonly<{
  exerciseName: string;
  profile: FormCheckProfile;
  setId: string;
  setNumber: number;
  onClose: () => void;
}>) {
  const language = useLanguage();
  const { analyzer, entryFor, save } = useFormCheck();
  const subscription = useOptionalSubscription();
  const entry = entryFor(setId);
  const [permission, requestPermission] = useCameraPermissions();
  const [step, setStep] = useState<Step>(entry ? 'result' : 'record');
  /** Where the replay starts, when the user opened it from a rep or a fault. */
  const [videoStart, setVideoStart] = useState<number | undefined>();
  const [upgradeVisible, setUpgradeVisible] = useState(false);
  const onUpgradeActivated = useRef<(() => void) | null>(null);
  const justExhaustedFreeChecks = useRef(false);
  const pending = useRef<PendingAttempt | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  function hasNoFreeCredits(): boolean {
    const data = subscription?.subscription;
    if (!data || data.is_premium || data.form_checks.unlimited) return false;
    return (data.form_checks.remaining ?? 0) <= 0;
  }

  function openFlowUpgrade(afterActivated?: () => void) {
    onUpgradeActivated.current = afterActivated ?? null;
    setUpgradeVisible(true);
  }

  async function finalizeAttempt(attempt: PendingAttempt, signal: AbortSignal) {
    const analysis =
      attempt.analysis ??
      (await analyzer.analyze({ profile, recording: attempt.recording, signal }));
    if (signal.aborted) return;
    attempt.analysis = analysis;

    // Only usable ('assessed') results consume one allowance credit per unique attempt_id.
    // Failed, unassessable, cancelled, camera-denied and result reviews are always free.
    if (analysis.status === 'assessed' && subscription) {
      const consumed = await subscription.consumeFormCheck(attempt.attemptId);
      if (signal.aborted) return;
      if (
        consumed.counted &&
        !consumed.subscription.is_premium &&
        !consumed.subscription.form_checks.unlimited &&
        (consumed.subscription.form_checks.remaining ?? 0) <= 0
      ) {
        justExhaustedFreeChecks.current = true;
      }
    }

    await save(setId, attempt.recording, analysis);
    if (!signal.aborted) {
      pending.current = null;
      setStep('result');
    }
  }

  async function analyze(recording: Recording, reuseAttempt?: PendingAttempt) {
    const attempt: PendingAttempt = reuseAttempt ?? {
      attemptId: createAttemptId(),
      recording,
    };
    pending.current = attempt;
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setStep('analyzing');
    try {
      await finalizeAttempt(attempt, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 402) {
        // Concurrent last-credit race: do not save as assessed; offer upgrade to unlock result.
        setStep(entry ? 'result' : 'failed');
        openFlowUpgrade(() => {
          if (pending.current) void analyze(pending.current.recording, pending.current);
        });
        return;
      }
      setStep('failed');
    }
  }

  function cancelAnalysis() {
    running.current?.abort();
    setStep(entry ? 'result' : 'record');
  }

  const recordAgain = () => {
    if (hasNoFreeCredits()) {
      openFlowUpgrade(() => setStep('record'));
      return;
    }
    setStep('record');
  };

  const handleClose = () => {
    const shouldPromptUpgrade = justExhaustedFreeChecks.current;
    justExhaustedFreeChecks.current = false;
    onClose();
    if (shouldPromptUpgrade) {
      subscription?.openUpgrade();
    }
  };

  const leaveRecording = () => (entry ? setStep('result') : handleClose());

  const quotaBanner = (
    <FormCheckQuotaBar onUpgrade={() => openFlowUpgrade()} showResetHint={false} />
  );

  function content() {
    if (step === 'record') {
      if (!permission) return null;
      if (!permission.granted)
        return (
          <ConsentScreen
            // Families only: a variant (diamond push-up…) is covered by its family's name.
            supportedNames={familyProfiles.map((value) =>
              language === 'es'
                ? (bundledSpecs[value.specId]?.name.es ?? value.name).toLowerCase()
                : value.name.toLowerCase(),
            )}
            denied={!permission.canAskAgain}
            quotaBanner={quotaBanner}
            onAllow={() => void requestPermission()}
            onOpenSettings={() => void Linking.openSettings()}
            onClose={leaveRecording}
          />
        );
      return (
        <RecordScreen
          profile={profile}
          exerciseName={exerciseName}
          setNumber={setNumber}
          onCancel={leaveRecording}
          onFinish={(recording) => void analyze(recording)}
        />
      );
    }
    if (step === 'analyzing') return <AnalyzingScreen onCancel={cancelAnalysis} />;
    if (step === 'failed')
      return (
        <AnalysisFailedScreen
          onRetry={() => {
            if (pending.current) void analyze(pending.current.recording, pending.current);
          }}
          onRecordAgain={recordAgain}
          onClose={onClose}
        />
      );
    if (!entry) return null;
    const hasVideo = Boolean(entry.recording.uri);
    if (step === 'video' && entry.recording.uri)
      return (
        <RecordingPlayer
          uri={entry.recording.uri}
          title={`${exerciseName} · ${getTranslation(language)('formcheck.FormCheckFlow.set')} ${setNumber}`}
          pose={entry.analysis.pose}
          startAt={videoStart}
          onBack={() => setStep('result')}
        />
      );
    const view = buildAnalysisView(
      profileById(entry.analysis.profileId) ?? profile,
      entry.analysis,
      language,
    );
    const shared = {
      exerciseName,
      setNumber,
      isDemo: analyzer.isDemo,
      hasVideo,
      onWatchVideo: (seconds?: number) => {
        setVideoStart(seconds);
        setStep('video');
      },
      onRecordAgain: recordAgain,
    };
    return view.kind === 'assessed' ? (
      <ResultScreen {...shared} view={view} quotaBanner={quotaBanner} onDone={handleClose} />
    ) : (
      <CannotAssessScreen {...shared} view={view} onLogByHand={handleClose} />
    );
  }
  let back = leaveRecording;
  if (step === 'result' || step === 'failed') back = handleClose;
  else if (step === 'video') back = () => setStep('result');
  else if (step === 'analyzing') back = cancelAnalysis;
  return (
    <Modal visible animationType="slide" onRequestClose={back}>
      {content()}
      <UpgradeSheet
        visible={upgradeVisible}
        subscription={subscription?.subscription}
        pending={subscription?.mutating ?? false}
        error={subscription?.mutationError ?? ''}
        onActivate={() => {
          void subscription?.activate().then((next) => {
            if (next) {
              setUpgradeVisible(false);
              const cb = onUpgradeActivated.current;
              onUpgradeActivated.current = null;
              cb?.();
            }
          });
        }}
        onDismiss={() => {
          setUpgradeVisible(false);
          onUpgradeActivated.current = null;
        }}
      />
    </Modal>
  );
}
