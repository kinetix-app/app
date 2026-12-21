import { getTranslation } from '@/i18n/catalog';
import type { ViewInstance } from 'react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { ScreenHeader, screenContentStyle } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { useLanguage } from '@/i18n/Language';
import { trainingApi } from '../api';
import { useSession } from './SessionProvider';
import { RoutineActionsMenu } from './RoutineActionsMenu';
import { RoutineCover } from './RoutineCover';
import type { ImagePickerAsset } from 'expo-image-picker';
import { pickRoutinePicture, routinePictureForm } from './routinePicture';
import { RoutineEditor } from './RoutineEditor';
import type { Routine, RoutineSummary } from '../schemas';
import { Button, Failure, IconButton, Loading, ui } from './ui';
import { JamPanels, jamKey, jamLinkUrl, jamsApi, jamsKey, type JamView } from '@/features/jams';
import { jamErrorMessage } from '@/features/jams/components/JamScreen';
import { TourTarget, useOptionalTour } from '@/features/tour';

export function TrainingWorkspace({
  accountId,
  active = true,
  onEditingChange,
  jamLink = null,
  onJamLinkHandled,
  openJamId = null,
  onJamOpened,
}: Readonly<{
  accountId: number;
  active?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** A Jam link token to open, e.g. from a /jam/{token} link. */
  jamLink?: string | null;
  onJamLinkHandled?: () => void;
  /** A joined Jam ID to open directly, e.g. after accepting an in-app Jam invitation. */
  openJamId?: number | null;
  onJamOpened?: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const session = useSession();
  const cache = useQueryClient();
  const [jamView, setJamView] = useState<JamView | null>(null);
  const [jamPending, setJamPending] = useState(false);
  const [jamError, setJamError] = useState('');
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  useEffect(() => {
    onEditingChange?.(editing !== null || jamView !== null);
    return () => onEditingChange?.(false);
  }, [editing, jamView, onEditingChange]);
  const [actions, setActions] = useState<{
    item: RoutineSummary;
    restoreFocus: () => void;
  } | null>(null);
  function closeActions() {
    const restore = actions?.restoreFocus;
    setActions(null);
    if (restore) requestAnimationFrame(restore);
  }
  const coverBusy = useRef(false);
  const [coverWorking, setCoverWorking] = useState(false);
  const [coverError, setCoverError] = useState('');
  const [failedCover, setFailedCover] = useState<{ id: number; asset: ImagePickerAsset } | null>(
    null,
  );
  const coverMutation = useMutation({
    mutationFn: ({ id, asset }: { id: number; asset?: ImagePickerAsset }) =>
      asset
        ? trainingApi.uploadPicture(id, routinePictureForm(asset))
        : trainingApi.removePicture(id),
    retry: false,
    onSuccess: (result, { asset }) => {
      if (!alive.current) return;
      cache.setQueryData(['training', accountId, 'routine', result.id, 'kg'], result);
      cache.setQueriesData<InfiniteData<Awaited<ReturnType<typeof trainingApi.routines>>>>(
        { queryKey: ['training', accountId, 'routines'] },
        (current) =>
          current
            ? {
                ...current,
                pages: current.pages.map((page) => ({
                  ...page,
                  items: page.items.map((item) =>
                    item.id === result.id ? { ...item, image_url: result.image_url } : item,
                  ),
                })),
              }
            : current,
      );
      void cache.invalidateQueries({ queryKey: ['training', accountId, 'routines'] });
      if (asset && actions?.item.id === result.id) closeActions();
      else
        setActions((current) =>
          current?.item.id === result.id
            ? { ...current, item: { ...current.item, image_url: result.image_url } }
            : current,
        );
      setFailedCover(null);
    },
  });
  async function manageCover(mode: 'choose' | 'remove' | 'retry') {
    if (coverBusy.current || !actions) return;
    coverBusy.current = true;
    setCoverWorking(true);
    setCoverError('');
    try {
      let asset: ImagePickerAsset | undefined;
      if (mode === 'choose') {
        const selected = await pickRoutinePicture(language);
        if (!alive.current || !selected) return;
        if ('error' in selected) {
          setCoverError(selected.error);
          return;
        }
        asset = selected.asset;
      } else if (mode === 'retry') {
        if (failedCover?.id !== actions.item.id) return;
        asset = failedCover.asset;
      }
      setFailedCover(asset ? { id: actions.item.id, asset } : null);
      await coverMutation.mutateAsync({ id: actions.item.id, asset });
    } catch {
      if (alive.current)
        setCoverError(getTranslation(language)('training.couldNotUpdateTheCoverTryAgain_d478b5'));
    } finally {
      coverBusy.current = false;
      if (alive.current) setCoverWorking(false);
    }
  }
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(timer);
  }, [saved]);
  const removeRoutine = useMutation({
    mutationFn: (id: number) => trainingApi.removeRoutine(id),
    retry: false,
    onSuccess: async (_, id) => {
      cache.setQueriesData<InfiniteData<Awaited<ReturnType<typeof trainingApi.routines>>>>(
        { queryKey: ['training', accountId, 'routines'] },
        (current) =>
          current
            ? {
                ...current,
                pages: current.pages.map((page) => ({
                  ...page,
                  items: page.items.filter((item) => item.id !== id),
                })),
              }
            : current,
      );
      setSaved(false);
      await cache.invalidateQueries({ queryKey: ['training', accountId, 'routines'] });
      cache.removeQueries({ queryKey: ['training', accountId, 'routine', id] });
      cache.removeQueries({ queryKey: ['training', accountId, 'routine-picture', id] });
      setActions(null);
    },
  });
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [starting, setStarting] = useState<number | null>(null);
  const [startFailure, setStartFailure] = useState<{ id: number; error: unknown } | null>(null);
  const startPending = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function startRoutine(id: number) {
    if (!session.ready || session.draft || startPending.current || session.storageError) return;
    setStartFailure(null);
    startPending.current = true;
    setStarting(id);
    try {
      const routine = await cache.query({
        queryKey: ['training', accountId, 'routine', id, 'kg'],
        queryFn: ({ signal }) => trainingApi.routine(id, signal),
        staleTime: 0,
        retry: false,
      });
      if (alive.current) session.start(routine);
    } catch (error) {
      if (alive.current) setStartFailure({ id, error });
    } finally {
      startPending.current = false;
      if (alive.current) setStarting(null);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => setName(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const list = useInfiniteQuery({
    queryKey: ['training', accountId, 'routines', name],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => trainingApi.routines(pageParam, signal, name),
    getNextPageParam: (page) =>
      page.items.length === page.limit ? page.offset + page.limit : undefined,
  });
  const detail = useQuery({
    queryKey: ['training', accountId, 'routine', editing, 'kg'],
    enabled: typeof editing === 'number',
    queryFn: ({ signal }) => trainingApi.routine(typeof editing === 'number' ? editing : 0, signal),
  });
  function onSaved(result: Routine) {
    cache.setQueryData(['training', accountId, 'routine', result.id, 'kg'], result);
    void cache.invalidateQueries({
      queryKey: ['training', accountId, 'routines'],
    });
    setEditing(null);
    setSaved(true);
  }
  async function createJam(routineId: number) {
    if (jamPending) return;
    setJamPending(true);
    setJamError('');
    try {
      const created = await jamsApi.create(routineId);
      cache.setQueryData(jamKey(accountId, created.jam.id), created.jam);
      void cache.invalidateQueries({ queryKey: [...jamsKey(accountId), 'list'] });
      setActions(null);
      setJamView({ kind: 'detail', id: created.jam.id, link: jamLinkUrl(created.link.token) });
    } catch (error) {
      setJamError(jamErrorMessage(error, language));
    } finally {
      setJamPending(false);
    }
  }
  // An opened link shows its invitation until the person moves on from it.
  const shownJam: JamView | null = jamLink
    ? { kind: 'invite', token: jamLink }
    : openJamId !== null
      ? { kind: 'detail', id: openJamId }
      : jamView;
  if (shownJam) {
    return (
      <JamPanels
        accountId={accountId}
        view={shownJam}
        active={active && (!session.draft || session.draft.minimized)}
        workoutActions={{
          activeDraft: Boolean(session.draft),
          available: session.ready && !session.pending && !session.storageError,
          start: session.startShared,
          resume: () => session.change((value) => ({ ...value, minimized: false })),
        }}
        onChange={(next) => {
          if (jamLink) onJamLinkHandled?.();
          if (openJamId !== null) onJamOpened?.();
          setJamView(next);
        }}
      />
    );
  }
  if (editing === 'new' || (typeof editing === 'number' && detail.data)) {
    return (
      <RoutineEditor
        key={editing}
        accountId={accountId}
        routine={editing === 'new' ? undefined : detail.data}
        onSaved={onSaved}
        onClose={() => setEditing(null)}
      />
    );
  }
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <FlatList
        aria-hidden={Boolean(actions)}
        accessibilityElementsHidden={Boolean(actions)}
        importantForAccessibility={actions ? 'no-hide-descendants' : 'auto'}
        contentContainerStyle={[ui.content, screenContentStyle]}
        data={list.data?.pages.flatMap((page) => page.items) ?? []}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={
          <RoutineListHeader
            search={search}
            onSearchChange={setSearch}
            onSearchSubmit={() => setName(search.trim())}
            onJams={() => setJamView({ kind: 'list' })}
            onNewRoutine={() => {
              setSaved(false);
              setEditing('new');
            }}
            saved={saved}
            listPending={list.isPending}
            listError={list.isError ? list.error : null}
            onRetryList={() => void list.refetch()}
            editing={editing}
            detailPending={detail.isPending}
            detailError={detail.isError ? detail.error : null}
            onRetryDetail={() => void detail.refetch()}
            onBackToRoutines={() => setEditing(null)}
          />
        }
        ListEmptyComponent={
          <EmptyRoutineState
            visible={!list.isPending && !list.isError}
            name={name}
            onCreate={() => setEditing('new')}
          />
        }
        renderItem={({ item }) => (
          <RoutineRow
            accountId={accountId}
            item={item}
            starting={starting === item.id}
            failure={startFailure?.id === item.id ? startFailure.error : undefined}
            onEdit={() => {
              setSaved(false);
              setEditing(item.id);
            }}
            onActions={(restoreFocus) => {
              removeRoutine.reset();
              setCoverError('');
              setFailedCover(null);
              setJamError('');
              setActions({ item, restoreFocus });
            }}
            canStart={session.ready && !session.storageError && !session.draft && starting === null}
            onStart={() => void startRoutine(item.id)}
            actionsOpen={actions?.item.id === item.id}
            onRetry={() => void startRoutine(item.id)}
          />
        )}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        onRefresh={() => {
          void list.refetch();
        }}
        ListFooterComponent={
          <RoutineListFooter
            visible={Boolean(list.hasNextPage)}
            loading={list.isFetchingNextPage}
            onMore={() => void list.fetchNextPage()}
          />
        }
      />
      {actions ? (
        <RoutineActionsMenu
          name={actions.item.name}
          canStart={session.ready && !session.storageError && !session.draft && starting === null}
          startHint={
            session.draft
              ? getTranslation(language)('training.finishOrDiscardYourOngoingWorkoutTo_3f209e')
              : getTranslation(language)('training.workoutStartingIsUnavailableTryAgainWhen_88ee0a')
          }
          canDelete={
            session.ready &&
            !session.storageError &&
            session.draft?.routineId !== actions.item.id &&
            starting === null
          }
          deleting={removeRoutine.isPending}
          deleteError={removeRoutine.isError ? removeRoutine.error : null}
          hasCover={Boolean(actions.item.image_url)}
          coverPending={coverWorking}
          coverError={coverError}
          onChooseCover={() => void manageCover('choose')}
          onRemoveCover={() => void manageCover('remove')}
          onRetryCover={failedCover ? () => void manageCover('retry') : undefined}
          onDelete={() => removeRoutine.mutate(actions.item.id)}
          onClose={closeActions}
          onEdit={() => {
            const id = actions.item.id;
            setActions(null);
            setSaved(false);
            setEditing(id);
          }}
          onStart={() => {
            const id = actions.item.id;
            closeActions();
            void startRoutine(id);
          }}
          onJam={() => void createJam(actions.item.id)}
          jamPending={jamPending}
          jamError={jamError}
        />
      ) : null}
    </SafeAreaView>
  );
}

type RoutineListHeaderProps = Readonly<{
  search: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onJams: () => void;
  onNewRoutine: () => void;
  saved: boolean;
  listPending: boolean;
  listError: Error | null;
  onRetryList: () => void;
  editing: number | 'new' | null;
  detailPending: boolean;
  detailError: Error | null;
  onRetryDetail: () => void;
  onBackToRoutines: () => void;
}>;

function RoutineListHeader({
  search,
  onSearchChange,
  onSearchSubmit,
  onJams,
  onNewRoutine,
  saved,
  listPending,
  listError,
  onRetryList,
  editing,
  detailPending,
  detailError,
  onRetryDetail,
  onBackToRoutines,
}: RoutineListHeaderProps) {
  const p = usePalette();
  const language = useLanguage();
  const tour = useOptionalTour();
  const editingRoutine = typeof editing === 'number';
  return (
    <View style={ui.gap}>
      <ScreenHeader title={getTranslation(language)('training.workouts_263b45')}>
        <View style={{ flexDirection: 'row', gap: spacing['space-3'] }}>
          <TourTarget id="jams">
            <Pressable
              testID="workout-jams-button"
              accessibilityRole="button"
              accessibilityLabel={getTranslation(language)('jams.jams')}
              onPress={() => {
                if (tour?.handleTargetPress('jams')) return;
                onJams();
              }}
              style={({ pressed }) => [styles.create, { opacity: pressed ? 0.55 : 1 }]}
            >
              <MaterialIcons name="groups" size={24} color={p['brand-ink']} />
              <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
                {getTranslation(language)('jams.jams')}
              </Text>
            </Pressable>
          </TourTarget>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={getTranslation(language)('training.newRoutine_128760')}
            onPress={onNewRoutine}
            style={({ pressed }) => [styles.create, { opacity: pressed ? 0.55 : 1 }]}
          >
            <Feather name="plus" size={24} color={p['brand-ink']} />
            <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
              {getTranslation(language)('training.routine_ce7cd4')}
            </Text>
          </Pressable>
        </View>
      </ScreenHeader>
      <TextField
        accessibilityLabel={getTranslation(language)('training.searchRoutines_240da1')}
        placeholder={getTranslation(language)('training.searchByName_27f10c')}
        maxLength={150}
        value={search}
        onChangeText={onSearchChange}
        onSubmitEditing={onSearchSubmit}
      />
      {saved ? (
        <Text accessibilityRole="alert" style={{ color: p.success }}>
          {getTranslation(language)('training.routineSaved_9682dd')}
        </Text>
      ) : null}
      {listPending || (editingRoutine && detailPending) ? <Loading /> : null}
      {listError ? <Failure error={listError} retry={onRetryList} /> : null}
      {editingRoutine && detailError ? (
        <View style={ui.gap}>
          <Failure error={detailError} retry={onRetryDetail} />
          <IconButton
            icon="arrow-left"
            label={getTranslation(language)('training.backToRoutines_ca811d')}
            onPress={onBackToRoutines}
          />
        </View>
      ) : null}
    </View>
  );
}

function EmptyRoutineState({
  visible,
  name,
  onCreate,
}: Readonly<{
  visible: boolean;
  name: string;
  onCreate: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  if (!visible) return null;
  if (name) {
    return (
      <View style={[ui.card, styles.empty, { backgroundColor: p['surface-200'] }]}>
        <View style={[styles.emptyIcon, { backgroundColor: p['brand-soft'] }]}>
          <Feather name="search" size={28} color={p['brand-ink']} />
        </View>
        <Text style={[ui.heading, { color: p.ink, textAlign: 'center' }]}>
          {getTranslation(language)('training.noRoutinesFound_29995e')}
        </Text>
        <Text style={[textStyles.body, { color: p['ink-muted'], textAlign: 'center' }]}>
          {getTranslation(language)('training.tryADifferentNameToFindYour_e21b06')}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.emptyIllustrationContainer}>
      <Image
        source={require('../../../../assets/images/empty-routines.png')}
        accessible={false}
        style={styles.emptyIllustration}
      />
      <Text style={[ui.heading, { color: p.ink, textAlign: 'center' }]}>
        {getTranslation(language)('training.buildYourFirstRoutine_68ab46')}
      </Text>
      <Text style={[textStyles.body, { color: p['ink-muted'], textAlign: 'center' }]}>
        {getTranslation(language)('training.chooseYourExercisesPlanYourSetsAnd_c4af52')}
      </Text>
      <Button
        title={getTranslation(language)('training.createRoutine_564806')}
        accessibilityLabel={getTranslation(language)('training.createRoutine_564806')}
        icon="plus"
        tone="positive"
        onPress={onCreate}
      />
    </View>
  );
}

function RoutineRow({
  accountId,
  item,
  starting,
  failure,
  onEdit,
  onActions,
  canStart,
  onStart,
  actionsOpen,
  onRetry,
}: Readonly<{
  accountId: number;
  item: RoutineSummary;
  starting: boolean;
  failure?: unknown;
  onEdit: () => void;
  onActions: (restoreFocus: () => void) => void;
  canStart: boolean;
  onStart: () => void;
  actionsOpen: boolean;
  onRetry: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const trigger = useRef<ViewInstance>(null);
  const performed = item.last_performed_at ? new Date(item.last_performed_at) : null;
  const locale = es ? 'es' : undefined;
  const date = performed
    ? performed.toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : getTranslation(language)('training.notTrainedYet_c16654');
  const count = `${item.exercise_count} ${item.exercise_count === 1 ? getTranslation(language)('training.exercise_48600f') : getTranslation(language)('training.exercises_280e85')}`;
  let dateLabel = date;
  if (performed && es) dateLabel = `Último entrenamiento: ${performed.toLocaleString(language)}`;
  else if (performed) dateLabel = `Last trained ${performed.toLocaleString()}`;
  return (
    <View style={[ui.card, styles.routineCard, { backgroundColor: p['surface-200'] }]}>
      <View style={styles.cardMain}>
        <RoutineCover
          accountId={accountId}
          routineId={item.id}
          path={item.image_url}
          size={sizes['control-height']}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={getTranslation(language)('dynamicMessages.edit_a899b6', {
            value1: item.name,
          })}
          accessibilityHint={getTranslation(language)('training.openRoutineDetailsAndEdit_c708fd')}
          accessibilityState={{ disabled: false }}
          onPress={onEdit}
          style={({ pressed }) => [styles.routineDetails, { opacity: pressed ? 0.55 : 1 }]}
        >
          <View style={styles.routineText}>
            <Text numberOfLines={2} style={[textStyles['title-lg'], { color: p.ink }]}>
              {item.name}
            </Text>
            {item.notes ? (
              <Text
                numberOfLines={2}
                ellipsizeMode="tail"
                style={[textStyles['body-sm'], { color: p['ink-muted'] }]}
              >
                {item.notes}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <Pressable
          ref={trigger}
          accessibilityRole="button"
          accessibilityLabel={getTranslation(language)('dynamicMessages.routineActionsFor_b301ae', {
            value1: item.name,
          })}
          accessibilityState={{ expanded: actionsOpen }}
          accessibilityHint={getTranslation(language)(
            'training.openTrainEditCoverAndDeleteOptions_eaf126',
          )}
          onPress={() => onActions(() => trigger.current?.focus())}
          style={({ pressed }) => [styles.actions, { opacity: pressed ? 0.55 : 1 }]}
        >
          <Feather name="more-horizontal" size={22} color={p['ink-muted']} />
        </Pressable>
      </View>
      <View style={styles.cardFooter}>
        <View
          style={{
            backgroundColor: p['surface-300'],
            borderRadius: radii['radius-pill'],
            paddingHorizontal: spacing['space-3'],
            paddingVertical: spacing['space-2'],
          }}
        >
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{count}</Text>
        </View>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          accessibilityLabel={dateLabel}
          style={[textStyles['body-sm'], { flex: 1, minWidth: 0, color: p['ink-muted'] }]}
        >
          {date}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={getTranslation(language)('dynamicMessages.start_794ce2', {
            value1: item.name,
          })}
          accessibilityHint={getTranslation(language)('training.trainThisRoutine_f90cb0')}
          accessibilityState={{ disabled: !canStart || starting, busy: starting }}
          disabled={!canStart || starting}
          onPress={onStart}
          style={({ pressed }) => ({
            width: sizes['tap-min'],
            height: sizes['tap-min'],
            borderRadius: radii['radius-md'],
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: p['brand-soft'],
            opacity: !canStart || starting || pressed ? 0.55 : 1,
          })}
        >
          {starting ? (
            <ActivityIndicator size="small" color={p['brand-ink']} />
          ) : (
            <MaterialIcons name="play-arrow" size={30} color={p['brand-ink']} />
          )}
        </Pressable>
      </View>
      {failure !== undefined ? <Failure error={failure} retry={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  create: {
    minWidth: sizes['tap-min'],
    minHeight: sizes['tap-min'],
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-1'],
  },
  empty: { alignItems: 'center', paddingVertical: spacing['space-8'], gap: spacing['space-4'] },
  emptyIcon: { padding: spacing['space-4'], borderRadius: radii['radius-lg'] },
  routineCard: {
    marginBottom: spacing['space-3'],
    padding: spacing['space-4'],
    gap: spacing['space-4'],
  },
  routineDetails: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
    minHeight: sizes['tap-min'],
  },
  routineText: { flex: 1, minWidth: 0, gap: spacing['space-1'] },
  cardMain: { flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing['space-2'] },
  actions: {
    width: sizes['tap-min'],
    height: sizes['tap-min'],
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIllustrationContainer: {
    alignItems: 'center',
    gap: spacing['space-3'],
    paddingVertical: spacing['space-4'],
    paddingHorizontal: spacing['space-4'],
  },
  emptyIllustration: {
    width: 220,
    height: 220,
  },
});

function RoutineListFooter({
  visible,
  loading,
  onMore,
}: Readonly<{ visible: boolean; loading: boolean; onMore: () => void }>) {
  const language = useLanguage();
  if (!visible) return null;
  return (
    <Button
      title={
        loading
          ? getTranslation(language)('training.loading_ab84a2')
          : getTranslation(language)('training.more_3efa6b')
      }
      disabled={loading}
      onPress={onMore}
      secondary
    />
  );
}
