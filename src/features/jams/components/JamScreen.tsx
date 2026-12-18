import { getTranslation } from '@/i18n/catalog';
import { useLanguage, type Language } from '@/i18n/Language';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import React, { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { WorkoutTemplate } from '@/features/feed/schemas';
import { PersonAvatar } from '@/features/friends';
import { Button, Failure, IconButton, Loading, ui } from '@/features/training/components/ui';
import type { SharedWorkoutSeed } from '@/features/training/sessionDraft';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { ApiError } from '@/services/apiClient';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { jamKey, jamLinkUrl, jamProgressKey, jamsApi, jamsKey } from '../api';
import { useJamLive } from '../live';
import type { JamDetail, JamProgress, JamSummary } from '../schemas';
import { WorkoutExerciseResults } from '@/features/training/components/WorkoutExerciseResults';
import { InviteFriendsToJam } from './JamDirectInvitations';

export type JamWorkoutActions = Readonly<{
  activeDraft: boolean;
  available: boolean;
  start: (seed: SharedWorkoutSeed) => Promise<boolean>;
  resume: () => void;
}>;

type JamScreenProps = Readonly<{
  accountId: number;
  jamId: number;
  /** Link returned when the Jam was just created, so it can be shared at once. */
  initialLink?: string | null;
  active: boolean;
  workoutActions: JamWorkoutActions;
  onBack: () => void;
}>;

export function jamTime(value: string, language: Language) {
  return new Date(value).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' });
}

/** Open until when, or how the Jam closed: ended by someone, or everyone finished. */
export function jamStateText(jam: JamSummary, language: Language) {
  const t = getTranslation(language);
  if (jam.is_open) return t('jams.openUntil', { value1: jamTime(jam.expires_at, language) });
  if (jam.ended_by) return t('jams.endedBy', { value1: jam.ended_by.display_name ?? '—' });
  if (jam.end_reason === 'everyone_finished') return t('jams.everyoneFinished');
  return t('jams.thisJamHasEnded');
}

/** A Jam: who is in it, its link for the creator to share, and its workout to start. */
export function JamScreen({
  accountId,
  jamId,
  initialLink = null,
  active,
  workoutActions,
  onBack,
}: JamScreenProps) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const cache = useQueryClient();
  // Kinetix-038: updates are pushed over the Jam socket; polling is only the fallback.
  const live = useJamLive(accountId, jamId, active);
  const jam = useQuery({
    queryKey: jamKey(accountId, jamId),
    queryFn: ({ signal }) => jamsApi.detail(jamId, signal),
    refetchInterval: active && !live ? 15000 : false,
  });
  const [link, setLink] = useState(initialLink);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<'link' | 'start' | 'end' | null>(null);
  const [template, setTemplate] = useState<WorkoutTemplate | null>(null);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const busy = useRef(false);

  useHardwareBack(() => {
    onBack();
    return true;
  }, active);

  function changed(next: JamDetail) {
    cache.setQueryData(jamKey(accountId, jamId), next);
    void cache.invalidateQueries({ queryKey: [...jamsKey(accountId), 'list'] });
  }

  async function run(kind: 'link' | 'start' | 'end', action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(kind);
    setError('');
    try {
      await action();
    } catch (error_) {
      if (error_ instanceof ApiError && error_.status === 410) void jam.refetch();
      setError(jamErrorMessage(error_, language));
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function newLink() {
    void run('link', async () => {
      setLink(jamLinkUrl((await jamsApi.link(jamId)).token));
    });
  }

  function start(accepted?: WorkoutTemplate) {
    void run('start', async () => {
      const workout = accepted ?? (await jamsApi.workout(jamId));
      setTemplate(workout);
      if (!workout.exercises.length || (!accepted && workout.skipped_exercises.length)) return;
      if (!(await workoutActions.start({ ...workout, jamId })))
        setError(t('jams.couldNotStartTheWorkoutTryAgain'));
    });
  }

  function end() {
    void run('end', async () => {
      changed(await jamsApi.end(jamId));
      setConfirmingEnd(false);
      setLink(null);
    });
  }

  const data = jam.data;
  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <ScrollView contentContainerStyle={ui.content}>
        <View style={ui.row}>
          <IconButton icon="arrow-left" label={t('jams.backToJams')} onPress={onBack} />
          <Text accessibilityRole="header" style={[ui.heading, { color: p.ink, flex: 1 }]}>
            {data?.title ?? t('jams.jam')}
          </Text>
        </View>
        {jam.isPending ? <Loading /> : null}
        {jam.isError && !data ? (
          <Failure error={jam.error} retry={() => void jam.refetch()} />
        ) : null}
        {data ? (
          <>
            <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
              {jamStateText(data, language)}
              {' · '}
              {t('jams.createdBy', { value1: data.creator.display_name ?? '—' })}
            </Text>

            {data.is_creator && data.is_open ? (
              <ShareLink
                accountId={accountId}
                jamId={data.id}
                link={link}
                pending={pending === 'link'}
                onCreate={newLink}
                onError={setError}
              />
            ) : null}

            <WorkoutAction
              data={data}
              template={template}
              pending={pending === 'start'}
              workoutActions={workoutActions}
              onStart={start}
            />

            {error ? (
              <Text accessibilityRole="alert" style={{ color: p.danger }}>
                {error}
              </Text>
            ) : null}

            <Text style={[textStyles['title-md'], { color: p.ink }]}>
              {t('jams.participants', { count: data.participant_count })}
            </Text>
            <JamParticipants accountId={accountId} jam={data} active={active} live={live} />

            {/* Kinetix-043: any participant can end the Jam for everyone. */}
            {data.is_open ? (
              confirmingEnd ? (
                <View style={ui.gap}>
                  <Text style={{ color: p.ink }}>{t('jams.endingStopsEveryLink')}</Text>
                  <Button
                    title={t('jams.keepJamOpen')}
                    secondary
                    disabled={pending === 'end'}
                    onPress={() => setConfirmingEnd(false)}
                  />
                  <Button
                    title={pending === 'end' ? t('jams.ending') : t('jams.endJam')}
                    tone="danger"
                    disabled={pending === 'end'}
                    onPress={end}
                  />
                </View>
              ) : (
                <View style={ui.gap}>
                  <Button
                    title={t('jams.endJam')}
                    secondary
                    disabled={pending !== null}
                    onPress={() => setConfirmingEnd(true)}
                  />
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('jams.endJamHint')}
                  </Text>
                </View>
              )
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ShareLink({
  accountId,
  jamId,
  link,
  pending,
  onCreate,
  onError,
}: Readonly<{
  accountId: number;
  jamId: number;
  link: string | null;
  pending: boolean;
  onCreate: () => void;
  onError: (message: string) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const [copied, setCopied] = useState(false);

  async function copy(value: string) {
    try {
      if (!(await Clipboard.setStringAsync(value))) throw new Error('copy failed');
      setCopied(true);
    } catch {
      onError(t('jams.couldNotCopyTheLink'));
    }
  }

  async function share(value: string) {
    try {
      if (Platform.OS !== 'web') await Share.share({ message: value });
      else if (typeof navigator.share === 'function') await navigator.share({ url: value });
      else await copy(value);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      onError(t('jams.couldNotShareTheLink'));
    }
  }

  return (
    <View style={[ui.card, { backgroundColor: p['surface-200'] }]}>
      <Text style={[textStyles['title-md'], { color: p.ink }]}>{t('jams.inviteFriends')}</Text>
      <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
        {t('jams.onlyYourFriendsCanJoin')}
      </Text>
      <InviteFriendsToJam accountId={accountId} jamId={jamId} />
      {link ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('jams.copyLink')}
            onPress={() => void copy(link)}
            style={({ pressed }) => [
              ui.row,
              {
                minHeight: sizes['control-height'],
                borderRadius: radii['radius-md'],
                borderWidth: 1,
                borderColor: p['line-strong'],
                padding: spacing['space-3'],
                backgroundColor: p['surface-300'],
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              numberOfLines={2}
              style={[textStyles['body-sm'], { flex: 1, minWidth: 0, color: p.ink }]}
            >
              {link}
            </Text>
            <Ionicons name="copy-outline" size={20} color={p['brand-ink']} />
          </Pressable>
          {copied ? (
            <Text accessibilityLiveRegion="polite" style={{ color: p.success }}>
              {t('jams.linkCopied')}
            </Text>
          ) : null}
          <Button title={t('jams.shareLink')} icon="share-2" onPress={() => void share(link)} />
        </>
      ) : (
        <Button
          title={pending ? t('jams.creatingLink') : t('jams.getALink')}
          icon="link"
          disabled={pending}
          onPress={onCreate}
        />
      )}
    </View>
  );
}

function WorkoutAction({
  data,
  template,
  pending,
  workoutActions,
  onStart,
}: Readonly<{
  data: JamDetail;
  template: WorkoutTemplate | null;
  pending: boolean;
  workoutActions: JamWorkoutActions;
  onStart: (accepted?: WorkoutTemplate) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  if (data.my_session_id !== null)
    return <Text style={{ color: p.success }}>{t('jams.youFinishedThisJamWorkout')}</Text>;
  if (!data.is_open) return null;
  if (workoutActions.activeDraft)
    return (
      <View style={ui.gap}>
        <Text style={{ color: p.ink }}>{t('jams.youAlreadyHaveAnActiveWorkout')}</Text>
        <Button title={t('jams.resumeActiveWorkout')} secondary onPress={workoutActions.resume} />
      </View>
    );
  if (template && !template.exercises.length)
    return (
      <Text accessibilityRole="alert" style={{ color: p.ink }}>
        {t('jams.noneOfTheseExercisesAreAvailable')}
      </Text>
    );
  if (template?.skipped_exercises.length)
    return (
      <View style={ui.gap}>
        <Text style={{ color: p.ink }}>
          {t('jams.theseExercisesWillBeSkipped', {
            value1: template.skipped_exercises.join(', '),
          })}
        </Text>
        <Button
          title={t('jams.startAvailableExercises')}
          disabled={pending || !workoutActions.available}
          onPress={() => onStart(template)}
        />
      </View>
    );
  return (
    <Button
      title={pending ? t('jams.startingWorkout') : t('jams.startWorkout')}
      icon="play"
      disabled={pending || !workoutActions.available}
      onPress={() => onStart()}
    />
  );
}

export function jamErrorMessage(error: unknown, language: Language) {
  const t = getTranslation(language);
  if (error instanceof ApiError) {
    if (error.status === 410) return t('jams.thisJamHasEnded');
    if (error.status === 403) return t('jams.onlyFriendsOfTheCreatorCanJoin');
    if (error.status === 404) return t('jams.thisJamIsNotAvailable');
    if (error.status === 422) return t('jams.chooseARoutineWithExercises');
  }
  return t('jams.somethingWentWrongTryAgain');
}

type ProgressStatus = JamProgress['participants'][number]['status'];

/** Everyone in the Jam with what they have done so far; tap someone to see their sets. */
function JamParticipants({
  accountId,
  jam,
  active,
  live,
}: Readonly<{ accountId: number; jam: JamDetail; active: boolean; live: boolean }>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const progress = useQuery({
    queryKey: jamProgressKey(accountId, jam.id),
    queryFn: ({ signal }) => jamsApi.progress(jam.id, signal),
    // Pushed live while the socket is connected; otherwise refresh while on screen.
    refetchInterval: active && jam.is_open && !live ? 10000 : false,
  });
  const [open, setOpen] = useState<number | null>(null);
  const rows =
    progress.data?.participants ??
    jam.participants.map((item) => ({
      person: item.person,
      status: (item.finished ? 'finished' : 'joined') as ProgressStatus,
      exercises: [],
    }));
  return (
    <View style={ui.gap}>
      {rows.map((item) => {
        const sets = item.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
        const expanded = open === item.person.id;
        const name = item.person.display_name ?? '—';
        return (
          <View key={item.person.id} style={ui.gap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('jams.seeSets', { value1: name })}
              accessibilityState={{ expanded, disabled: !item.exercises.length }}
              disabled={!item.exercises.length}
              onPress={() => setOpen(expanded ? null : item.person.id)}
              style={({ pressed }) => [
                ui.row,
                { gap: spacing['space-3'], opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <PersonAvatar accountId={accountId} person={item.person} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={[textStyles.body, { color: p.ink }]}>{name}</Text>
                {item.exercises.length ? (
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('jams.setsDone', { count: sets })}
                  </Text>
                ) : null}
              </View>
              <Text style={[textStyles['body-sm'], { color: statusColor(item.status, p) }]}>
                {statusLabel(item.status, t)}
              </Text>
              {item.exercises.length ? (
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={p['ink-muted']}
                />
              ) : null}
            </Pressable>
            {expanded
              ? item.exercises.map((exercise, position) => (
                  <WorkoutExerciseResults
                    key={`${item.person.id}-${exercise.exercise_id}-${position}`}
                    position={position}
                    exercise={{
                      id: `${exercise.exercise_id}-${position}`,
                      name: exercise.name,
                      imageUrl: exercise.image_url ?? null,
                      sets: exercise.sets,
                    }}
                  />
                ))
              : null}
          </View>
        );
      })}
    </View>
  );
}

function statusLabel(status: ProgressStatus, t: ReturnType<typeof getTranslation>) {
  if (status === 'finished') return t('jams.finished');
  if (status === 'training') return t('jams.trainingNow');
  return t('jams.joined');
}

function statusColor(status: ProgressStatus, p: ReturnType<typeof usePalette>) {
  if (status === 'finished') return p.success;
  if (status === 'training') return p['brand-ink'];
  return p['ink-muted'];
}
