import { getTranslation } from '@/i18n/catalog';
import { selectCopy, useLanguage, type Language } from '@/i18n/Language';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import React, { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { Badge, type BadgeTone } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { WorkoutTemplate } from '@/features/feed/schemas';
import { PersonAvatar } from '@/features/friends';
import { Failure, Loading, ui } from '@/features/training/components/ui';
import type { SharedWorkoutSeed } from '@/features/training/sessionDraft';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { ApiError } from '@/services/apiClient';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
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
    if (confirmingEnd) {
      if (pending !== 'end') setConfirmingEnd(false);
      return true;
    }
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
  const headerSubtitle = data
    ? `${jamStateText(data, language)} · ${t('jams.createdBy', { value1: data.creator.display_name ?? '—' })}`
    : undefined;

  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      <View
        aria-hidden={confirmingEnd}
        accessibilityElementsHidden={confirmingEnd}
        importantForAccessibility={confirmingEnd ? 'no-hide-descendants' : 'auto'}
        style={ui.screen}
      >
        <PageHeader
          sticky
          title={data?.title ?? t('jams.jam')}
          subtitle={headerSubtitle}
          onBack={onBack}
          backLabel={t('jams.backToJams')}
          navigationLabel={t('jams.jams')}
        />
        <ScrollView contentContainerStyle={ui.content}>
          {jam.isPending ? <Loading /> : null}
          {jam.isError && !data ? (
            <Failure error={jam.error} retry={() => void jam.refetch()} />
          ) : null}
          {data ? (
            <>
              <WorkoutAction
                data={data}
                template={template}
                pending={pending === 'start'}
                workoutActions={workoutActions}
                onStart={start}
              />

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

              {error ? (
                <Text accessibilityRole="alert" style={[textStyles.body, { color: p.danger }]}>
                  {error}
                </Text>
              ) : null}

              <View style={styles.section}>
                <Text style={[textStyles['title-md'], { color: p.ink }]}>
                  {t('jams.participants', { count: data.participant_count })}
                </Text>
                <JamParticipants accountId={accountId} jam={data} active={active} live={live} />
              </View>

              {/* Kinetix-043: any participant can end the Jam for everyone. */}
              {data.is_open ? (
                <View style={[styles.endSection, { borderTopColor: p.line }]}>
                  <AppAction
                    variant="danger"
                    compact
                    icon="close-circle-outline"
                    label={t('jams.endJam')}
                    disabled={pending !== null}
                    onPress={() => setConfirmingEnd(true)}
                  />
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('jams.endJamHint')}
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </View>

      {confirmingEnd && data?.is_open ? (
        <AppDialog
          title={t('jams.endJam')}
          busy={pending === 'end'}
          onClose={() => setConfirmingEnd(false)}
        >
          <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
            {t('jams.endingStopsEveryLink')}
          </Text>
          <View style={styles.dialogActions}>
            <AppAction
              variant="neutral"
              icon="close-outline"
              label={t('jams.keepJamOpen')}
              disabled={pending === 'end'}
              onPress={() => setConfirmingEnd(false)}
            />
            <AppAction
              variant="danger"
              icon="stop-circle-outline"
              label={pending === 'end' ? t('jams.ending') : t('jams.endJam')}
              disabled={pending === 'end'}
              onPress={end}
            />
          </View>
        </AppDialog>
      ) : null}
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
    <SurfaceCard style={styles.inviteStrip}>
      <View style={styles.inviteHeader}>
        <View style={styles.inviteTitleRow}>
          <Ionicons name="link-outline" size={18} color={p['brand-ink']} />
          <Text style={[textStyles.label, { color: p.ink }]}>{t('jams.inviteFriends')}</Text>
        </View>
        {copied ? (
          <Text accessibilityLiveRegion="polite" style={[textStyles.caption, { color: p.success }]}>
            {t('jams.linkCopied')}
          </Text>
        ) : null}
      </View>

      <InviteFriendsToJam accountId={accountId} jamId={jamId} />

      {link ? (
        <>
          <View
            style={[styles.linkChip, { backgroundColor: p['surface-300'], borderColor: p.line }]}
          >
            <Text
              numberOfLines={1}
              ellipsizeMode="middle"
              style={[textStyles['body-sm'], { color: p['ink-muted'], flex: 1 }]}
            >
              {link}
            </Text>
          </View>
          <View style={styles.inviteActions}>
            <AppAction
              fill
              compact
              variant="neutral"
              icon="copy-outline"
              label={selectCopy(language === 'es', 'Copiar', 'Copy')}
              accessibilityLabel={t('jams.copyLink')}
              onPress={() => void copy(link)}
            />
            <AppAction
              fill
              compact
              variant="positive"
              icon="share-outline"
              label={t('jams.shareLink')}
              onPress={() => void share(link)}
            />
          </View>
        </>
      ) : (
        <AppAction
          variant="positive"
          compact
          icon="link-outline"
          label={pending ? t('jams.creatingLink') : t('jams.getALink')}
          disabled={pending}
          onPress={onCreate}
        />
      )}
    </SurfaceCard>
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
    return (
      <SurfaceCard style={styles.statusBanner}>
        <View style={styles.bannerRow}>
          <Ionicons name="checkmark-circle" size={20} color={p.success} />
          <Text style={[textStyles.label, { color: p.success, flex: 1 }]}>
            {t('jams.youFinishedThisJamWorkout')}
          </Text>
        </View>
      </SurfaceCard>
    );
  if (!data.is_open) return null;
  if (workoutActions.activeDraft)
    return (
      <SurfaceCard style={styles.actionCard}>
        <Text style={[textStyles['body-sm'], { color: p.ink }]}>
          {t('jams.youAlreadyHaveAnActiveWorkout')}
        </Text>
        <AppAction
          variant="neutral"
          icon="play-outline"
          label={t('jams.resumeActiveWorkout')}
          onPress={workoutActions.resume}
        />
      </SurfaceCard>
    );
  if (template && !template.exercises.length)
    return (
      <SurfaceCard style={styles.actionCard}>
        <Text accessibilityRole="alert" style={[textStyles.body, { color: p.ink }]}>
          {t('jams.noneOfTheseExercisesAreAvailable')}
        </Text>
      </SurfaceCard>
    );
  if (template?.skipped_exercises.length)
    return (
      <SurfaceCard style={styles.actionCard}>
        <Text style={[textStyles['body-sm'], { color: p.ink }]}>
          {t('jams.theseExercisesWillBeSkipped', {
            value1: template.skipped_exercises.join(', '),
          })}
        </Text>
        <AppAction
          variant="primary"
          icon="play"
          label={t('jams.startAvailableExercises')}
          disabled={pending || !workoutActions.available}
          onPress={() => onStart(template)}
        />
      </SurfaceCard>
    );
  return (
    <AppAction
      variant="primary"
      icon="play"
      label={pending ? t('jams.startingWorkout') : t('jams.startWorkout')}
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
    <View style={styles.participantList}>
      {rows.map((item) => {
        const sets = item.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
        const expanded = open === item.person.id;
        const name = item.person.display_name ?? '—';
        const expandable = item.exercises.length > 0;
        return (
          <View
            key={item.person.id}
            style={[
              styles.participantCard,
              { backgroundColor: p['surface-200'], borderColor: p.line },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('jams.seeSets', { value1: name })}
              accessibilityState={{ expanded, disabled: !expandable }}
              disabled={!expandable}
              onPress={() => setOpen(expanded ? null : item.person.id)}
              style={({ pressed }) => [styles.participantHeader, { opacity: pressed ? 0.7 : 1 }]}
            >
              <PersonAvatar accountId={accountId} person={item.person} size={40} />
              <View style={styles.participantInfo}>
                <Text numberOfLines={1} style={[textStyles.label, { color: p.ink }]}>
                  {name}
                </Text>
                {expandable ? (
                  <Text style={[textStyles['body-sm'], styles.tabular, { color: p['ink-muted'] }]}>
                    {t('jams.setsDone', { count: sets })}
                  </Text>
                ) : null}
              </View>
              <Badge tone={statusTone(item.status)} label={statusLabel(item.status, t)} />
              {expandable ? (
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={p['ink-muted']}
                />
              ) : null}
            </Pressable>
            {expanded ? (
              <View style={[styles.participantExercises, { borderTopColor: p.line }]}>
                {item.exercises.map((exercise, position) => (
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
                ))}
              </View>
            ) : null}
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

function statusTone(status: ProgressStatus): BadgeTone {
  if (status === 'finished') return 'success';
  if (status === 'training') return 'brand';
  return 'neutral';
}

const styles = StyleSheet.create({
  section: { gap: spacing['space-3'] },
  inviteStrip: { padding: spacing['space-3'], gap: spacing['space-3'] },
  inviteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing['space-2'],
  },
  inviteTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
  linkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-2'],
    borderRadius: radii['radius-sm'],
    borderWidth: 1,
  },
  inviteActions: {
    flexDirection: 'row',
    gap: spacing['space-2'],
  },
  actionCard: { gap: spacing['space-3'] },
  statusBanner: { paddingVertical: spacing['space-3'] },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing['space-2'] },
  participantList: { gap: spacing['space-2'] },
  participantCard: {
    borderRadius: radii['radius-lg'],
    borderWidth: 1,
    padding: spacing['space-3'],
    gap: spacing['space-3'],
  },
  participantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
  },
  participantInfo: { flex: 1, minWidth: 0, gap: 2 },
  participantExercises: {
    borderTopWidth: 1,
    paddingTop: spacing['space-3'],
    gap: spacing['space-3'],
  },
  endSection: {
    borderTopWidth: 1,
    paddingTop: spacing['space-4'],
    gap: spacing['space-2'],
  },
  dialogActions: { gap: spacing['space-2'] },
  tabular: { fontVariant: ['tabular-nums'] },
});
