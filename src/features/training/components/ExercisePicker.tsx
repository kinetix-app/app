import Ionicons from '@expo/vector-icons/Ionicons';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import React, { useEffect, useId, useRef, useState } from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { Badge } from '@/components/Badge';
import { IconButton } from '@/components/IconButton';
import { PageHeader } from '@/components/PageHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TextField } from '@/components/TextField';
import { formCheckExerciseNames, profileForExercise } from '@/features/formcheck/profiles';
import { getTranslation } from '@/i18n/catalog';
import { selectCopy, useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { trainingApi } from '../api';
import { catalogueLabel } from '../catalogueLabels';
import type { Exercise, ExerciseOriginFilter, ExerciseSummary } from '../schemas';
import { BodyPartFilter, type ActivityFilter } from './BodyPartFilter';
import { CustomExerciseForm } from './CustomExerciseForm';
import { ExerciseDetails } from './ExerciseDetails';
import { ExerciseImage } from './ExerciseImage';
import { Failure, Loading, ui } from './ui';

export function ExercisePicker({
  accountId,
  onSelect,
  onClose,
  maxSelection = 500,
}: Readonly<{
  accountId: number;
  onSelect: (exercises: ExerciseSummary[]) => Promise<number[]> | number[];
  maxSelection?: number;
  onClose: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const queryClient = useQueryClient();
  const submitting = useRef(false);
  const list = useRef<FlatList<ExerciseSummary>>(null);
  const [selection, setSelection] = useState<ExerciseSummary[]>([]);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(false);
  const [bookmarkPending, setBookmarkPending] = useState<number[]>([]);
  const [bookmarkError, setBookmarkError] = useState(false);
  const [mode, setMode] = useState<'list' | 'create'>('list');
  const [createInitialName, setCreateInitialName] = useState('');

  function toggle(exercise: ExerciseSummary) {
    if (adding) return;
    setSelection((items) => {
      if (items.some((item) => item.id === exercise.id)) {
        return items.filter((item) => item.id !== exercise.id);
      }
      return items.length < maxSelection ? [...items, exercise] : items;
    });
  }

  async function submit() {
    if (submitting.current || !selection.length) return;
    submitting.current = true;
    setAdding(true);
    setAddError(false);
    try {
      const added = await onSelect(selection);
      const remaining = selection.filter((item) => !added.includes(item.id));
      setSelection(remaining);
      if (!remaining.length) onClose();
      else setAddError(true);
    } catch {
      setAddError(true);
    } finally {
      submitting.current = false;
      setAdding(false);
    }
  }

  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [bodyParts, setBodyParts] = useState<string[]>([]);
  const [activityType, setActivityType] = useState<ActivityFilter>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [origin, setOrigin] = useState<ExerciseOriginFilter>('all');
  const [formCheckOnly, setFormCheckOnly] = useState(false);
  const [activityRevision, setActivityRevision] = useState(0);
  const pickerInstance = useId();

  function selectActivityType(next: ActivityFilter) {
    if (next === activityType) return;
    setActivityType(next);
    setActivityRevision((revision) => revision + 1);
  }

  async function toggleBookmark(exercise: ExerciseSummary) {
    if (adding || bookmarkPending.includes(exercise.id)) return;
    setBookmarkError(false);
    setBookmarkPending((ids) => [...ids, exercise.id]);
    try {
      const updated = exercise.bookmarked
        ? await trainingApi.unbookmarkExercise(exercise.id)
        : await trainingApi.bookmarkExercise(exercise.id);
      updateCachedExerciseBookmark(queryClient, accountId, updated.exercise_id, updated.bookmarked);
      void queryClient.invalidateQueries({
        queryKey: ['training', accountId, 'exercises'],
        refetchType: 'inactive',
      });
    } catch {
      setBookmarkError(true);
    } finally {
      setBookmarkPending((ids) => ids.filter((id) => id !== exercise.id));
    }
  }

  const [filterOpen, setFilterOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [bodyParts, name, activityType, bookmarkedOnly, origin, formCheckOnly]);

  useEffect(() => {
    const timer = setTimeout(() => setName(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const groups = useQuery({
    queryKey: ['training', accountId, 'body-parts'],
    queryFn: ({ signal }) => trainingApi.bodyParts(signal),
  });

  const query = useInfiniteQuery({
    queryKey: exerciseListQueryKey(
      accountId,
      bodyParts,
      name,
      activityType,
      bookmarkedOnly,
      origin,
      pickerInstance,
      activityRevision,
      formCheckOnly,
    ),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      fetchExercisesPage(
        bodyParts,
        pageParam,
        signal,
        name,
        activityType,
        bookmarkedOnly,
        origin,
        formCheckOnly,
      ),
    getNextPageParam: (page) =>
      page.items.length === page.limit ? page.offset + page.limit : undefined,
  });

  function openCreate(initialName = '') {
    Keyboard.dismiss();
    setCreateInitialName(initialName);
    setMode('create');
  }

  function handleCreated(created: Exercise) {
    void queryClient.invalidateQueries({ queryKey: ['training', accountId, 'exercises'] });
    void queryClient.invalidateQueries({ queryKey: ['training', accountId, 'body-parts'] });
    setSelection((items) => {
      if (items.some((item) => item.id === created.id) || items.length >= maxSelection) {
        return items;
      }
      return [...items, created];
    });
    setMode('list');
  }

  function handleModalClose() {
    if (adding) return;
    if (mode === 'create') {
      setMode('list');
      return;
    }
    onClose();
  }

  let listFooter = null;
  if (query.isFetchingNextPage) listFooter = <Loading />;
  else if (query.isFetchNextPageError)
    listFooter = (
      <Failure
        error={query.error}
        retry={() => void query.fetchNextPage({ cancelRefetch: false })}
      />
    );

  return (
    <Modal onRequestClose={handleModalClose} animationType="slide">
      <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
        <KeyboardAvoidingView
          style={ui.screen}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
        >
          {mode === 'create' ? (
            <CustomExerciseForm
              accountId={accountId}
              initialName={createInitialName}
              bodyPartOptions={groups.data?.items ?? []}
              backLabel={t('training.backToCatalogue')}
              onCancel={() => setMode('list')}
              onSaved={handleCreated}
            />
          ) : (
            <>
              <FlatList
                aria-hidden={filterOpen || detailId !== null}
                accessibilityElementsHidden={filterOpen || detailId !== null}
                importantForAccessibility={
                  filterOpen || detailId !== null ? 'no-hide-descendants' : 'auto'
                }
                ref={list}
                testID="exercise-catalogue"
                style={{ flex: 1, minHeight: 0 }}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                data={query.data?.pages.flatMap((page) => page.items) ?? []}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={[ui.content, selection.length > 0 && { paddingBottom: 120 }]}
                ListHeaderComponent={
                  <ExerciseCatalogueHeader
                    activityType={activityType}
                    onClearActivity={() => selectActivityType('all')}
                    bookmarkedOnly={bookmarkedOnly}
                    onClearBookmarked={() => setBookmarkedOnly(false)}
                    origin={origin}
                    onChangeOrigin={setOrigin}
                    formCheckOnly={formCheckOnly}
                    onClearFormCheck={() => setFormCheckOnly(false)}
                    bookmarkError={bookmarkError}
                    search={search}
                    setSearch={setSearch}
                    setName={setName}
                    bodyParts={bodyParts}
                    setBodyParts={setBodyParts}
                    setFilterOpen={setFilterOpen}
                    onCreate={() => openCreate(search.trim())}
                    onClose={onClose}
                    adding={adding}
                    pending={query.isPending}
                    error={query.isError && !query.isFetchNextPageError ? query.error : null}
                    onRetry={() => void query.refetch()}
                  />
                }
                ListEmptyComponent={
                  !query.isPending && !query.isError ? (
                    <ExerciseCatalogueEmpty
                      searchName={name}
                      bookmarkedOnly={bookmarkedOnly}
                      origin={origin}
                      formCheckOnly={formCheckOnly}
                      disabled={adding}
                      onCreate={() => openCreate(name)}
                    />
                  ) : undefined
                }
                renderItem={({ item }) => (
                  <ExercisePickerRow
                    accountId={accountId}
                    item={item}
                    adding={adding}
                    bookmarkPending={bookmarkPending.includes(item.id)}
                    selected={selection.some((exercise) => exercise.id === item.id)}
                    atCapacity={selection.length >= maxSelection}
                    onDetails={() => setDetailId(item.id)}
                    onToggle={() => toggle(item)}
                    onToggleBookmark={() => void toggleBookmark(item)}
                  />
                )}
                onEndReachedThreshold={0.5}
                onEndReached={() => {
                  if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError)
                    void query.fetchNextPage({ cancelRefetch: false });
                }}
                ListFooterComponent={listFooter ?? undefined}
              />
              <ExerciseSelectionAction
                count={selection.length}
                hidden={filterOpen || detailId !== null}
                bottom={0}
                adding={adding}
                addError={addError}
                onSubmit={() => void submit()}
              />
            </>
          )}
        </KeyboardAvoidingView>
        {mode === 'list' && filterOpen ? (
          <BodyPartFilter
            selected={bodyParts}
            activityType={activityType}
            bookmarkedOnly={bookmarkedOnly}
            customOnly={origin === 'custom'}
            formCheckOnly={formCheckOnly}
            options={groups.data?.items ?? []}
            pending={groups.isPending}
            error={groups.error}
            retry={() => {
              void groups.refetch();
            }}
            onClose={() => setFilterOpen(false)}
            onApply={(parts, activity, savedOnly, customOnly, onlyFormCheck) => {
              setBodyParts(parts);
              selectActivityType(activity);
              setBookmarkedOnly(savedOnly);
              setOrigin(customOnly ? 'custom' : 'all');
              setFormCheckOnly(onlyFormCheck);
              setFilterOpen(false);
            }}
          />
        ) : null}
        {mode === 'list' && detailId !== null ? (
          <ExerciseDetails
            accountId={accountId}
            exerciseId={detailId}
            onClose={() => setDetailId(null)}
            onUpdated={(updated) => {
              setSelection((items) =>
                items.map((item) => (item.id === updated.id ? updated : item)),
              );
            }}
            onDeleted={(deletedId) => {
              setSelection((items) => items.filter((item) => item.id !== deletedId));
            }}
            onAdd={
              adding ||
              selection.length >= maxSelection ||
              selection.some((item) => item.id === detailId)
                ? undefined
                : (exercise) => {
                    toggle(exercise);
                    setDetailId(null);
                  }
            }
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function fetchExercisesPage(
  bodyParts: string[],
  pageParam: number,
  signal: AbortSignal,
  name: string,
  activityType: ActivityFilter,
  bookmarkedOnly: boolean,
  origin: ExerciseOriginFilter,
  formCheckOnly: boolean,
) {
  if (formCheckOnly) {
    // Only catalogue entries have form check; the API matches their names exactly.
    return trainingApi.exercises(
      bodyParts,
      pageParam,
      signal,
      name,
      activityType === 'all' ? '' : activityType,
      bookmarkedOnly ? true : undefined,
      'catalogue',
      formCheckExerciseNames(),
    );
  }
  if (origin !== 'all') {
    return trainingApi.exercises(
      bodyParts,
      pageParam,
      signal,
      name,
      activityType === 'all' ? '' : activityType,
      bookmarkedOnly ? true : undefined,
      origin,
    );
  }
  if (bookmarkedOnly) {
    return trainingApi.exercises(
      bodyParts,
      pageParam,
      signal,
      name,
      activityType === 'all' ? '' : activityType,
      true,
    );
  }
  return activityType === 'all'
    ? trainingApi.exercises(bodyParts, pageParam, signal, name)
    : trainingApi.exercises(bodyParts, pageParam, signal, name, activityType);
}

function ExerciseCatalogueEmpty({
  searchName,
  bookmarkedOnly,
  origin,
  formCheckOnly,
  disabled,
  onCreate,
}: Readonly<{
  searchName: string;
  bookmarkedOnly: boolean;
  origin: ExerciseOriginFilter;
  formCheckOnly: boolean;
  disabled: boolean;
  onCreate: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);

  if (formCheckOnly) {
    // A new custom exercise would not have form check either, so there is nothing to create.
    return <Text style={{ color: p['ink-muted'] }}>{t('training.noFormCheckExercisesFound')}</Text>;
  }

  if (searchName) {
    return (
      <SurfaceCard>
        <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
          {t(
            bookmarkedOnly
              ? 'training.noSavedExercisesFound'
              : 'training.noExercisesFoundTryAnotherNameOr_4ddf82',
          )}
        </Text>
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {t('training.noSearchMatchHint', { name: searchName })}
        </Text>
        <AppAction
          compact
          variant="positive"
          icon="add"
          label={t('training.createMatchingExercise', { name: searchName })}
          disabled={disabled}
          onPress={onCreate}
        />
      </SurfaceCard>
    );
  }

  if (origin === 'custom' && !bookmarkedOnly) {
    return (
      <SurfaceCard>
        <Ionicons name="barbell-outline" size={32} color={p['brand-ink']} />
        <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
          {t('training.noCustomExercisesYet')}
        </Text>
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {t('training.noCustomExercisesHint')}
        </Text>
        <AppAction
          compact
          variant="positive"
          icon="add"
          label={t('training.createCustomExercise')}
          disabled={disabled}
          onPress={onCreate}
        />
      </SurfaceCard>
    );
  }

  return (
    <Text style={{ color: p['ink-muted'] }}>
      {t(
        bookmarkedOnly
          ? 'training.noSavedExercisesFound'
          : 'training.noExercisesFoundTryAnotherNameOr_4ddf82',
      )}
    </Text>
  );
}

function ExercisePickerRow({
  accountId,
  item,
  adding,
  bookmarkPending,
  selected,
  atCapacity,
  onDetails,
  onToggle,
  onToggleBookmark,
}: Readonly<{
  accountId: number;
  item: ExerciseSummary;
  adding: boolean;
  bookmarkPending: boolean;
  selected: boolean;
  atCapacity: boolean;
  onDetails: () => void;
  onToggle: () => void;
  onToggleBookmark: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const selectionVerb = selected
    ? { en: 'Deselect', es: 'Deseleccionar' }
    : { en: 'Select', es: 'Seleccionar' };
  const disabled = adding || (!selected && atCapacity);
  const formCheck = !item.is_custom && profileForExercise(item.name) !== undefined;
  const bookmarkDisabled = adding || bookmarkPending;
  const bookmarkLabel = t(item.bookmarked ? 'training.unsaveExercise' : 'training.saveExercise', {
    name: item.name,
  });
  let bookmarkBackground = p['surface-300'];
  if (item.bookmarked) {
    bookmarkBackground = selected ? p['surface-200'] : p['brand-soft'];
  }
  const subtitle = (
    item.body_parts?.map((part) => catalogueLabel(part, language)).join(' · ') ||
    (item.activity_type === 'cardio'
      ? t('training.exerciseTypeCardio')
      : t('training.gymExercise_3b38a2'))
  ).toLowerCase();

  return (
    <View
      style={[
        ui.row,
        {
          alignItems: 'stretch',
          padding: spacing['space-3'],
          borderRadius: radii['radius-lg'],
          backgroundColor: selected ? p['brand-soft'] : p['surface-200'],
          borderWidth: 1,
          borderColor: selected ? p.brand : p.line,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('dynamicMessages.detailsFor_43fa13', { value1: item.name })}
        disabled={adding}
        onPress={onDetails}
        style={({ pressed }) => ({
          width: 88,
          height: 88,
          borderRadius: radii['radius-md'],
          overflow: 'hidden',
          backgroundColor: p['surface-300'],
          alignItems: 'center',
          justifyContent: 'center',
          opacity: adding || pressed ? 0.75 : 1,
        })}
      >
        <ExerciseImage
          accountId={accountId}
          imageUrl={item.image_url}
          accessibilityLabel={item.name}
          resizeMode="contain"
          style={{ width: '100%', height: '100%' }}
          fallback={
            <Ionicons
              name={item.activity_type === 'cardio' ? 'walk-outline' : 'barbell-outline'}
              size={28}
              color={p['ink-muted']}
            />
          }
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${selectionVerb[language]} ${item.name}`}
        accessibilityHint={formCheck ? t('training.formCheckAvailable') : undefined}
        accessibilityState={{ selected, disabled }}
        disabled={disabled}
        onPress={onToggle}
        style={({ pressed }) => ({
          flex: 1,
          justifyContent: 'center',
          gap: spacing['space-1'],
          paddingVertical: spacing['space-1'],
          opacity: disabled || pressed ? 0.65 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing['space-1'] }}>
          <Text
            style={[textStyles.label, { color: selected ? p['brand-ink'] : p.ink, flexShrink: 1 }]}
          >
            {item.name}
          </Text>
          {selected ? <Ionicons name="checkmark-circle" size={18} color={p['brand-ink']} /> : null}
        </View>
        <Text
          style={[textStyles['body-sm'], { color: selected ? p['brand-ink'] : p['ink-muted'] }]}
        >
          {subtitle}
        </Text>
        {item.is_custom || formCheck ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing['space-1'] }}>
            {item.is_custom ? (
              <Badge label={t('training.originCustom')} icon="person-outline" tone="brand" />
            ) : null}
            {formCheck ? (
              <Badge label={t('training.formCheckBadge')} icon="videocam-outline" tone="success" />
            ) : null}
          </View>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={bookmarkLabel}
        accessibilityState={{
          selected: item.bookmarked,
          disabled: bookmarkDisabled,
          busy: bookmarkPending,
        }}
        disabled={bookmarkDisabled}
        onPress={onToggleBookmark}
        style={({ pressed }) => ({
          alignSelf: 'flex-start',
          width: sizes['tap-min'],
          height: sizes['tap-min'],
          borderRadius: radii['radius-pill'],
          backgroundColor: bookmarkBackground,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: bookmarkDisabled || pressed ? 0.55 : 1,
        })}
      >
        <Ionicons
          name={item.bookmarked ? 'bookmark' : 'bookmark-outline'}
          size={22}
          color={item.bookmarked ? p['brand-ink'] : p['ink-muted']}
        />
      </Pressable>
    </View>
  );
}

function ExerciseCatalogueHeader({
  activityType,
  onClearActivity,
  bookmarkedOnly,
  onClearBookmarked,
  origin,
  onChangeOrigin,
  formCheckOnly,
  onClearFormCheck,
  bookmarkError,
  search,
  setSearch,
  setName,
  bodyParts,
  setBodyParts,
  setFilterOpen,
  onCreate,
  onClose,
  adding,
  pending,
  error,
  onRetry,
}: Readonly<{
  activityType: ActivityFilter;
  onClearActivity: () => void;
  bookmarkedOnly: boolean;
  onClearBookmarked: () => void;
  origin: ExerciseOriginFilter;
  onChangeOrigin: (origin: ExerciseOriginFilter) => void;
  formCheckOnly: boolean;
  onClearFormCheck: () => void;
  bookmarkError: boolean;
  search: string;
  setSearch: (value: string) => void;
  setName: (value: string) => void;
  bodyParts: string[];
  setBodyParts: React.Dispatch<React.SetStateAction<string[]>>;
  setFilterOpen: (open: boolean) => void;
  onCreate: () => void;
  onClose: () => void;
  adding: boolean;
  pending: boolean;
  error: Error | null;
  onRetry: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const es = language === 'es';
  const activeFilterCount =
    bodyParts.length +
    (activityType === 'all' ? 0 : 1) +
    (bookmarkedOnly ? 1 : 0) +
    (origin === 'custom' ? 1 : 0) +
    (formCheckOnly ? 1 : 0);
  const filterLabel = activeFilterCount
    ? {
        en: `Filter body parts (${activeFilterCount} active)`,
        es: `Filtrar zonas musculares (${activeFilterCount} activos)`,
      }
    : { en: 'Filter body parts', es: 'Filtrar zonas musculares' };
  const activityName =
    activityType === 'cardio' ? { en: 'Cardio', es: 'cardio' } : { en: 'Gym', es: 'gimnasio' };
  const activityLabels = { en: 'Gym', es: 'Gimnasio' };
  const activeActivityLabel = activityType === 'cardio' ? 'Cardio' : activityLabels[language];

  return (
    <View style={ui.gap}>
      <View style={ui.gap}>
        <PageHeader
          title={t('training.addExercise_89dbcf')}
          backLabel={t('training.closeExercisePicker_b009b6')}
          navigationLabel={t('training.back_c16499')}
          onBack={onClose}
          disabled={adding}
          actions={
            <AppAction
              compact
              variant="positive"
              icon="add"
              label={t('training.createCustomExercise')}
              disabled={adding}
              onPress={onCreate}
            />
          }
        />
        <View style={ui.row}>
          <TextField
            containerStyle={{ flex: 1 }}
            leading={<Ionicons name="search" size={20} color={p['ink-muted']} />}
            trailing={
              search ? (
                <IconButton
                  icon="close"
                  variant="ghost"
                  label={t('training.clearExerciseSearch_6e8166')}
                  onPress={() => {
                    setSearch('');
                    setName('');
                  }}
                />
              ) : null
            }
            accessibilityLabel={t('training.searchExercises_17d7ef')}
            placeholder={t('training.searchByName_27f10c')}
            maxLength={200}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            onSubmitEditing={() => setName(search.trim())}
          />
          <IconButton
            icon="options-outline"
            variant={activeFilterCount > 0 ? 'positive' : 'neutral'}
            label={filterLabel[language]}
            onPress={() => {
              Keyboard.dismiss();
              setFilterOpen(true);
            }}
          />
        </View>
        <View style={[ui.row, { flexWrap: 'wrap' }]}>
          {activityType !== 'all' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={selectCopy(
                es,
                `Quitar filtro de ${activityName.es}`,
                `Remove ${activityName.en} filter`,
              )}
              onPress={onClearActivity}
              style={[
                ui.row,
                {
                  minHeight: sizes['tap-min'],
                  paddingHorizontal: spacing['space-3'],
                  paddingVertical: spacing['space-2'],
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['brand-soft'],
                },
              ]}
            >
              <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
                {activeActivityLabel}
              </Text>
              <Ionicons name="close" size={16} color={p['brand-ink']} />
            </Pressable>
          ) : null}
          {bookmarkedOnly ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('training.removeSavedFilter')}
              onPress={onClearBookmarked}
              style={[
                ui.row,
                {
                  minHeight: sizes['tap-min'],
                  paddingHorizontal: spacing['space-3'],
                  paddingVertical: spacing['space-2'],
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['brand-soft'],
                },
              ]}
            >
              <Ionicons name="bookmark" size={16} color={p['brand-ink']} />
              <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
                {t('training.saved')}
              </Text>
              <Ionicons name="close" size={16} color={p['brand-ink']} />
            </Pressable>
          ) : null}
          {origin === 'custom' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('training.removeCustomFilter')}
              onPress={() => onChangeOrigin('all')}
              style={[
                ui.row,
                {
                  minHeight: sizes['tap-min'],
                  paddingHorizontal: spacing['space-3'],
                  paddingVertical: spacing['space-2'],
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['brand-soft'],
                },
              ]}
            >
              <Ionicons name="barbell" size={16} color={p['brand-ink']} />
              <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
                {t('training.originCustom')}
              </Text>
              <Ionicons name="close" size={16} color={p['brand-ink']} />
            </Pressable>
          ) : null}
          {formCheckOnly ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('training.removeFormCheckFilter')}
              onPress={onClearFormCheck}
              style={[
                ui.row,
                {
                  minHeight: sizes['tap-min'],
                  paddingHorizontal: spacing['space-3'],
                  paddingVertical: spacing['space-2'],
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['brand-soft'],
                },
              ]}
            >
              <Ionicons name="videocam" size={16} color={p['brand-ink']} />
              <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
                {t('training.formCheckBadge')}
              </Text>
              <Ionicons name="close" size={16} color={p['brand-ink']} />
            </Pressable>
          ) : null}
          {activityType !== 'cardio' ? (
            <CatalogueBodyPartBadges bodyParts={bodyParts} setBodyParts={setBodyParts} />
          ) : null}
          {bodyParts.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('training.clearAllBodyPartFilters_87ef3e')}
              onPress={() => setBodyParts([])}
              style={({ pressed }) => ({
                alignSelf: 'center',
                minHeight: sizes['tap-min'],
                justifyContent: 'center',
                paddingHorizontal: spacing['space-2'],
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
                {t('training.clearAll_715244')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {bookmarkError ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {t('training.couldNotUpdateBookmark')}
        </Text>
      ) : null}
      {pending ? <Loading /> : null}
      {error !== null ? <Failure error={error} retry={onRetry} /> : null}
    </View>
  );
}

type ExercisePages = InfiniteData<Awaited<ReturnType<typeof trainingApi.exercises>>, number>;

const SAVED_FILTER_KEY_INDEX = 6;

function exerciseListQueryKey(
  accountId: number,
  bodyParts: string[],
  name: string,
  activityType: ActivityFilter,
  bookmarkedOnly: boolean,
  origin: ExerciseOriginFilter,
  pickerInstance: string,
  activityRevision: number,
  formCheckOnly: boolean,
) {
  return [
    'training',
    accountId,
    'exercises',
    bodyParts,
    name,
    activityType,
    bookmarkedOnly,
    origin,
    pickerInstance,
    activityRevision,
    formCheckOnly,
  ] as const;
}

function updateCachedExerciseBookmark(
  cache: QueryClient,
  accountId: number,
  exerciseId: number,
  bookmarked: boolean,
) {
  for (const [key, data] of cache.getQueriesData<ExercisePages>({
    queryKey: ['training', accountId, 'exercises'],
  })) {
    if (!data) continue;
    const savedFilterActive = key[SAVED_FILTER_KEY_INDEX] === true;
    cache.setQueryData<ExercisePages>(key, {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        items:
          savedFilterActive && !bookmarked
            ? page.items.filter((item) => item.id !== exerciseId)
            : page.items.map((item) => (item.id === exerciseId ? { ...item, bookmarked } : item)),
      })),
    });
  }
  cache.setQueryData<Exercise>(['training', accountId, 'exercise', exerciseId], (detail) =>
    detail ? { ...detail, bookmarked } : detail,
  );
}

function ExerciseSelectionAction({
  count,
  hidden,
  bottom,
  adding,
  addError,
  onSubmit,
}: Readonly<{
  count: number;
  hidden: boolean;
  bottom: number;
  adding: boolean;
  addError: boolean;
  onSubmit: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const addLabels = es
    ? { adding: 'Añadiendo…', add: `Añadir ejercicios (${count})` }
    : { adding: 'Adding…', add: `Add exercises (${count})` };
  const title = adding ? addLabels.adding : addLabels.add;
  if (count === 0) return null;
  return (
    <View
      testID="exercise-selection-action"
      aria-hidden={hidden}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={{
        position: 'absolute',
        bottom: bottom + spacing['space-4'],
        left: spacing['space-4'],
        right: spacing['space-4'],
        alignSelf: 'center',
        gap: spacing['space-2'],
      }}
    >
      {addError ? (
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {getTranslation(language)('training.couldNotAddAllExercisesYourRemaining_f6542d')}
        </Text>
      ) : null}
      <AppAction variant="primary" icon="add" label={title} onPress={onSubmit} disabled={adding} />
    </View>
  );
}

function CatalogueBodyPartBadges({
  bodyParts,
  setBodyParts,
}: Readonly<{
  bodyParts: string[];
  setBodyParts: React.Dispatch<React.SetStateAction<string[]>>;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  return (
    <>
      {bodyParts.length === 0 ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {getTranslation(language)('training.allBodyParts_46db89')}
        </Text>
      ) : (
        bodyParts.map((part) => (
          <Pressable
            key={part}
            accessibilityRole="button"
            accessibilityLabel={
              es ? `Quitar filtro de ${catalogueLabel(part, language)}` : `Remove ${part} filter`
            }
            onPress={() => setBodyParts((previous) => previous.filter((value) => value !== part))}
            style={[
              ui.row,
              {
                minHeight: sizes['tap-min'],
                paddingHorizontal: spacing['space-3'],
                paddingVertical: spacing['space-2'],
                borderRadius: radii['radius-pill'],
                backgroundColor: p['brand-soft'],
              },
            ]}
          >
            <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
              {catalogueLabel(part, language).toLowerCase()}
            </Text>
            <Ionicons name="close" size={16} color={p['brand-ink']} />
          </Pressable>
        ))
      )}
    </>
  );
}
