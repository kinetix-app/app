import { getTranslation } from '@/i18n/catalog';
import React, { useEffect, useRef, useState } from 'react';
import { useLanguage, type Language } from '@/i18n/Language';
import { BackHandler, KeyboardAvoidingView, Modal, Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { useToast } from '@/components/Toast';
import { radii, usePalette } from '@/theme/tokens';
import DraggableFlatList from './ExerciseDragList';
import { ExerciseDetails } from './ExerciseDetails';
import { ExercisePicker } from './ExercisePicker';
import { emptyActualSet, type SessionDraft } from '../sessionDraft';
import { ui } from './ui';
import { SetFields } from './SetFields';
import { WorkoutExerciseCard, WorkoutExerciseSummary, WorkoutTimer } from './WorkoutEditor';
import { useSession } from './SessionProvider';
import { FormCheckFlow, profileForExercise, useOptionalFormCheck } from '@/features/formcheck';
import { FormCheckQuotaBar, useOptionalSubscription } from '@/features/subscriptions';
import { JamSessionBar } from '@/features/jams/components/JamSessionBar';

export function OngoingSession() {
  const session = useSession();
  const { draft, change } = session;
  const p = usePalette();
  const { showToast } = useToast();
  const language = useLanguage();
  const lastError = useRef('');
  useEffect(() => {
    if (session.error && session.error !== lastError.current) {
      lastError.current = session.error;
      showToast(session.error, undefined, 'error');
    } else if (!session.error) {
      lastError.current = '';
    }
  }, [session.error, showToast]);
  const es = language === 'es';
  const [picker, setPicker] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [finishPrompt, setFinishPrompt] = useState(false);
  const [actions, setActions] = useState(false);
  const [fallbackSelected, setFallbackSelected] = useState<string | null>(null);
  const selected = typeof session.setSelected === 'function' ? session.selected : fallbackSelected;
  const setSelected =
    typeof session.setSelected === 'function' ? session.setSelected : setFallbackSelected;
  const [details, setDetails] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const formCheck = useOptionalFormCheck();
  const subscription = useOptionalSubscription();
  const [checking, setChecking] = useState<{
    exerciseName: string;
    setId: string;
    setNumber: number;
  } | null>(null);
  const pullStart = useRef<number | null>(null);
  const pendingModalAction = useRef<(() => void) | null>(null);
  function runAfterModalClose(close: () => void, action: () => void) {
    if (Platform.OS === 'ios') {
      pendingModalAction.current = action;
      close();
    } else {
      close();
      action();
    }
  }
  function flushPendingModalAction() {
    const action = pendingModalAction.current;
    pendingModalAction.current = null;
    action?.();
  }
  const minimize = () => change((value) => ({ ...value, minimized: true }));
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      minimize();
      return true;
    });
    return () => listener.remove();
  });
  if (!draft) return null;
  const locked = Boolean(draft.frozen) || session.pending;
  function editSlot(
    id: string,
    edit: (slot: SessionDraft['exercises'][number]) => SessionDraft['exercises'][number],
  ) {
    change((value) => ({
      ...value,
      exercises: value.exercises.map((slot) => (slot.id === id ? edit(slot) : slot)),
    }));
  }
  function updateSet(
    slotId: string,
    setId: string,
    next: SessionDraft['exercises'][number]['sets'][number],
  ) {
    editSlot(slotId, (value) => ({
      ...value,
      sets: value.sets.map((old) => (old.id === setId ? { ...next, saved: false } : old)),
    }));
  }
  function removeSet(slotId: string, setId: string) {
    editSlot(slotId, (value) => ({
      ...value,
      sets: value.sets.filter((old) => old.id !== setId),
    }));
  }
  async function confirmSet(slot: SessionDraft['exercises'][number], setId: string) {
    if (!draft) return;
    const set = slot.sets.find((value) => value.id === setId);
    if (!set) return;
    await session.saveSet(slot.id, setId);
  }
  function renderSets(slot: SessionDraft['exercises'][number], index: number) {
    if (!draft) return null;
    return (
      <View style={ui.gap}>
        {slot.sets.map((set, i) => (
          <React.Fragment key={set.id}>
            <SetFields
              label={
                es ? `Ejercicio ${index + 1}, serie ${i + 1}` : `Exercise ${index + 1} set ${i + 1}`
              }
              set={set}
              cardio={slot.exercise.activity_type === 'cardio'}
              number={i + 1}
              guidance={slot.guidance[i]}
              saved={set.saved}
              onConfirm={() => void confirmSet(slot, set.id)}
              unit="kg"
              disabled={locked}
              onChange={(next) => updateSet(slot.id, set.id, next)}
              onRemove={() => removeSet(slot.id, set.id)}
            />
            {!slot.exercise.is_custom && formCheck && profileForExercise(slot.exercise.name)
              ? (() => {
                  const recorded = formCheck.entryFor(set.id);
                  const labels = es
                    ? { recorded: 'Revisar', record: 'Grabar', set: 'serie' }
                    : { recorded: 'Review', record: 'Record', set: 'set' };
                  const isRecordTarget =
                    !recorded && i === slot.sets.findIndex((value) => !value.saved);
                  if (!recorded && !isRecordTarget) return null;
                  const openCheck = () =>
                    setChecking({
                      exerciseName: slot.exercise.name,
                      setId: set.id,
                      setNumber: i + 1,
                    });
                  const handlePress = () => {
                    if (
                      !recorded &&
                      subscription?.subscription &&
                      !subscription.subscription.is_premium &&
                      !subscription.subscription.form_checks.unlimited &&
                      (subscription.subscription.form_checks.remaining ?? 0) <= 0
                    ) {
                      subscription.openUpgrade({ onActivated: openCheck });
                      return;
                    }
                    openCheck();
                  };
                  return (
                    <View style={ui.gap}>
                      <AppAction
                        variant="positive"
                        icon={recorded ? 'eye-outline' : 'camera-outline'}
                        label={`${recorded ? labels.recorded : labels.record} ${labels.set} ${i + 1}`}
                        onPress={handlePress}
                        disabled={session.pending}
                      />
                      {isRecordTarget ? <FormCheckQuotaBar /> : null}
                    </View>
                  );
                })()
              : null}
          </React.Fragment>
        ))}
      </View>
    );
  }
  function finish() {
    if (!draft) return;
    if (!draft.frozen && draft.routineId !== null) setFinishPrompt(true);
    else void session.finish();
  }
  const header = (
    <View style={ui.gap}>
      <View
        testID="workout-pull-handle"
        accessibilityLabel={getTranslation(language)('training.pullDownToMinimizeWorkout_4ceeb5')}
        accessibilityState={{ disabled: session.pending }}
        onStartShouldSetResponder={() => !session.pending}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent }) => {
          pullStart.current = nativeEvent.pageY;
        }}
        onResponderRelease={({ nativeEvent }) => {
          if (
            pullStart.current !== null &&
            nativeEvent.pageY - pullStart.current > 64 &&
            !session.pending
          )
            minimize();
          pullStart.current = null;
        }}
        onResponderTerminate={() => {
          pullStart.current = null;
        }}
        style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <View
          style={{
            width: 40,
            height: 4,
            borderRadius: radii['radius-pill'],
            backgroundColor: p['line-strong'],
          }}
        />
      </View>
      <View style={ui.row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
            {draft.name}
          </Text>
          <WorkoutTimer startedAt={draft.startedAt} endedAt={draft.frozen?.ended_at} compact />
        </View>
        <AppAction
          variant="primary"
          compact
          label={finishButtonTitle(Boolean(draft.frozen), language)}
          onPress={finish}
          disabled={session.pending || dragging || session.storageError}
        />
      </View>
      {draft.jamId ? <JamSessionBar accountId={session.accountId} jamId={draft.jamId} /> : null}
      {draft.frozen ? (
        <Text accessibilityRole="alert" style={{ color: p['ink-muted'] }}>
          {getTranslation(language)('training.resultsAreLockedRetryFinishToSave_24e526')}
        </Text>
      ) : null}
      {draft.frozen ? (
        <AppAction
          variant="neutral"
          label={getTranslation(language)('training.reviewLockedSets_a081f6')}
          onPress={() => void session.recoverFrozen()}
          disabled={session.pending}
        />
      ) : null}
      {session.storageError ? (
        <AppAction
          variant="neutral"
          label={getTranslation(language)('training.retryStorage_13babc')}
          onPress={() => {
            void session.retryStorage();
          }}
        />
      ) : null}
    </View>
  );
  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <KeyboardAvoidingView
        style={ui.screen}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        aria-hidden={
          discard || finishPrompt || actions || picker || details !== null || checking !== null
        }
        accessibilityElementsHidden={
          discard || finishPrompt || actions || picker || details !== null || checking !== null
        }
        importantForAccessibility={
          discard || finishPrompt || actions || picker || details !== null || checking !== null
            ? 'no-hide-descendants'
            : 'auto'
        }
      >
        <DraggableFlatList
          data={draft.exercises}
          keyExtractor={(item) => item.id}
          containerStyle={ui.screen}
          contentContainerStyle={ui.content}
          testID="session-exercises"
          keyboardShouldPersistTaps="handled"
          activationDistance={8}
          onScrollOffsetChange={(offset) => {
            if (offset < -80 && !session.pending && !dragging) minimize();
          }}
          onDragBegin={() => setDragging(true)}
          onDragEnd={({ from, to }) => {
            if (!locked)
              change((value) => {
                const exercises = [...value.exercises];
                exercises.splice(to, 0, ...exercises.splice(from, 1));
                return { ...value, exercises };
              });
            setDragging(false);
          }}
          ListHeaderComponent={header}
          renderItem={({ item, getIndex, drag, isActive }) => {
            const index = getIndex() ?? 0;
            return (
              <WorkoutExerciseCard
                exercise={item.exercise}
                dragId={locked ? undefined : `reorder-card-${item.id}`}
                onDrag={locked ? undefined : drag}
                onMove={(delta) => {
                  const to = index + delta;
                  if (!locked && to >= 0 && to < draft.exercises.length)
                    change((value) => {
                      const exercises = [...value.exercises];
                      exercises.splice(to, 0, ...exercises.splice(index, 1));
                      return { ...value, exercises };
                    });
                }}
                active={isActive}
                disabled={locked || dragging}
                onSets={() => setSelected(selected === item.id ? null : item.id)}
                expanded={selected === item.id}
                onDetails={() => setDetails(item.exercise.id)}
                summary={
                  <WorkoutExerciseSummary
                    sets={item.sets}
                    cardio={item.exercise.activity_type === 'cardio'}
                    savedCount={item.sets.filter((set) => set.saved).length}
                  />
                }
                onRemove={() => {
                  change((value) => ({
                    ...value,
                    exercises: value.exercises.filter((slot) => slot.id !== item.id),
                  }));
                  if (selected === item.id) setSelected(null);
                }}
                onAddSet={() =>
                  editSlot(item.id, (value) => ({
                    ...value,
                    sets: [...value.sets, emptyActualSet('kg')],
                  }))
                }
                addSetLabel={
                  es ? `Añadir serie al ejercicio ${index + 1}` : `Add set to exercise ${index + 1}`
                }
                canAddSet={item.sets.length < 100}
                confirmSets
              >
                {renderSets(item, index)}
              </WorkoutExerciseCard>
            );
          }}
          ListFooterComponent={
            <View style={ui.gap}>
              {!draft.exercises.length ? (
                <Text style={{ color: p['ink-muted'] }}>
                  {getTranslation(language)('training.addExercisesToRecordYourWorkout_9c4148')}
                </Text>
              ) : null}
              <AppAction
                variant="positive"
                icon="add"
                label={getTranslation(language)('training.addExercise_89dbcf')}
                onPress={() => setPicker(true)}
                disabled={locked || dragging || draft.exercises.length >= 500}
              />
              <AppAction
                variant="neutral"
                icon="ellipsis-horizontal"
                label={getTranslation(language)('training.moreActions_80a4a7')}
                onPress={() => setActions(true)}
                disabled={locked || dragging}
              />
            </View>
          }
        />
      </KeyboardAvoidingView>
      {picker ? (
        <ExercisePicker
          accountId={session.accountId}
          onClose={() => setPicker(false)}
          maxSelection={500 - draft.exercises.length}
          onSelect={async (exercises) => {
            const added: number[] = [];
            for (const exercise of exercises) {
              const id = await session.addExercise(exercise);
              if (!id) break;
              added.push(exercise.id);
              setSelected(id);
            }
            return added;
          }}
        />
      ) : null}
      {actions ? (
        <AppDialog
          title={getTranslation(language)('training.workoutActions_840795')}
          onClose={() => setActions(false)}
        >
          <View style={ui.gap}>
            <AppAction
              variant="neutral"
              icon="sync-outline"
              label={getTranslation(language)('training.syncWorkout_34738a')}
              disabled={locked}
              onPress={() => {
                setActions(false);
                void session.sync();
              }}
            />
            <AppAction
              variant="primary"
              icon="checkmark-outline"
              label={finishButtonTitle(Boolean(draft.frozen), language)}
              disabled={session.storageError}
              onPress={() => {
                setActions(false);
                finish();
              }}
            />
            <AppAction
              variant="danger"
              icon="trash-outline"
              label={getTranslation(language)('training.discardWorkout_2f6be5')}
              disabled={locked}
              onPress={() => {
                setActions(false);
                setDiscard(true);
              }}
            />
            <AppAction
              variant="neutral"
              icon="close-outline"
              label={getTranslation(language)('training.cancel_a25d0b')}
              onPress={() => setActions(false)}
            />
          </View>
        </AppDialog>
      ) : null}
      {checking && profileForExercise(checking.exerciseName) ? (
        <FormCheckFlow
          exerciseName={checking.exerciseName}
          profile={profileForExercise(checking.exerciseName)!}
          setId={checking.setId}
          setNumber={checking.setNumber}
          onClose={() => setChecking(null)}
        />
      ) : null}
      {details !== null ? (
        <ExerciseDetails
          accountId={session.accountId}
          exerciseId={details}
          onClose={() => setDetails(null)}
        />
      ) : null}
      <Modal
        visible={finishPrompt}
        transparent
        animationType="fade"
        onDismiss={flushPendingModalAction}
        onRequestClose={() => setFinishPrompt(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
            backgroundColor: p.scrim,
          }}
        >
          <View
            accessibilityViewIsModal
            style={[
              ui.card,
              {
                backgroundColor: p['surface-200'],
                borderWidth: 1,
                borderColor: p.line,
                width: '100%',
                maxWidth: 420,
              },
            ]}
          >
            <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
              {getTranslation(language)('training.updateTheRoutine_31c254')}
            </Text>
            <Text style={{ color: p['ink-muted'] }}>
              {getTranslation(language)(
                'training.finishThisWorkoutUpdateTheOriginalRoutine_974469',
              )}
            </Text>
            <AppAction
              variant="neutral"
              icon="checkmark-outline"
              label={getTranslation(language)('training.keepRoutine_c9f850')}
              onPress={() =>
                runAfterModalClose(
                  () => setFinishPrompt(false),
                  () => {
                    void session.finish(false);
                  },
                )
              }
            />
            <AppAction
              variant="primary"
              icon="refresh-outline"
              label={getTranslation(language)('training.updateRoutine_6be511')}
              disabled={!draft.exercises.length}
              onPress={() =>
                runAfterModalClose(
                  () => setFinishPrompt(false),
                  () => {
                    void session.finish(true);
                  },
                )
              }
            />
            <AppAction
              variant="neutral"
              icon="close-outline"
              label={getTranslation(language)('training.cancel_a25d0b')}
              onPress={() => setFinishPrompt(false)}
            />
          </View>
        </View>
      </Modal>
      <Modal
        visible={discard}
        transparent
        animationType="fade"
        onDismiss={flushPendingModalAction}
        onRequestClose={() => setDiscard(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
            backgroundColor: p.scrim,
          }}
        >
          <View
            accessibilityViewIsModal
            style={[
              ui.card,
              {
                backgroundColor: p['surface-200'],
                borderWidth: 1,
                borderColor: p.line,
                width: '100%',
                maxWidth: 420,
              },
            ]}
          >
            <Text accessibilityRole="alert" style={[ui.heading, { color: p.ink }]}>
              {getTranslation(language)('training.discardThisWorkout_a7a3ef')}
            </Text>
            <Text style={{ color: p['ink-muted'] }}>
              {getTranslation(language)('training.theDraftWorkoutAndItsRecordedResults_271fea')}
            </Text>
            <AppAction
              variant="neutral"
              icon="arrow-back-outline"
              label={getTranslation(language)('training.keepRecording_97af35')}
              onPress={() => setDiscard(false)}
            />
            <AppAction
              variant="danger"
              icon="trash-outline"
              label={getTranslation(language)('training.discard_671592')}
              onPress={() =>
                runAfterModalClose(
                  () => setDiscard(false),
                  () => {
                    void session.discard();
                  },
                )
              }
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function finishButtonTitle(frozen: boolean, language: Language) {
  if (frozen) return getTranslation(language)('training.retryFinish_24636b');
  return getTranslation(language)('training.finish_5ad2b2');
}
