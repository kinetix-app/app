import { getTranslation } from '@/i18n/catalog';
import { Feather, Ionicons } from '@expo/vector-icons';
import React, { useEffect, useId, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import {
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TextField } from '@/components/TextField';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { BodyPartFilter, type ActivityFilter } from './BodyPartFilter';
import { trainingApi } from '../api';
import { ExerciseDetails } from './ExerciseDetails';
import type { Exercise, ExerciseSummary } from '../schemas';
import { selectCopy, useLanguage } from '@/i18n/Language';
import { catalogueLabel } from '../catalogueLabels';
import { Button, Failure, IconButton, Loading, ui } from './ui';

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
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const submitting = useRef(false);
  const list = useRef<FlatList<ExerciseSummary>>(null);
  const [selection, setSelection] = useState<ExerciseSummary[]>([]);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(false);
  const [bookmarkPending, setBookmarkPending] = useState<number[]>([]);
  const [bookmarkError, setBookmarkError] = useState(false);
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
  }, [bodyParts, name, activityType, bookmarkedOnly]);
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
      pickerInstance,
      activityRevision,
    ),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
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
    },
    getNextPageParam: (page) =>
      page.items.length === page.limit ? page.offset + page.limit : undefined,
  });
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
    <Modal
      onRequestClose={() => {
        if (!adding) onClose();
      }}
      animationType="slide"
    >
      <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
        <KeyboardAvoidingView
          style={ui.screen}
          behavior={Platform.OS === 'ios' ? 'height' : undefined}
        >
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
                bookmarkError={bookmarkError}
                search={search}
                setSearch={setSearch}
                setName={setName}
                bodyParts={bodyParts}
                setBodyParts={setBodyParts}
                setFilterOpen={setFilterOpen}
                onClose={onClose}
                adding={adding}
                pending={query.isPending}
                error={query.isError && !query.isFetchNextPageError ? query.error : null}
                onRetry={() => void query.refetch()}
              />
            }
            ListEmptyComponent={
              (!query.isPending && !query.isError ? (
                <Text style={{ color: p['ink-muted'] }}>
                  {getTranslation(language)(
                    bookmarkedOnly
                      ? 'training.noSavedExercisesFound'
                      : 'training.noExercisesFoundTryAnotherNameOr_4ddf82',
                  )}
                </Text>
              ) : null) ?? undefined
            }
            renderItem={({ item }) => (
              <ExercisePickerRow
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
            bottom={insets.bottom}
            adding={adding}
            addError={addError}
            onSubmit={() => void submit()}
          />
        </KeyboardAvoidingView>
        {filterOpen ? (
          <BodyPartFilter
            selected={bodyParts}
            activityType={activityType}
            bookmarkedOnly={bookmarkedOnly}
            options={groups.data?.items ?? []}
            pending={groups.isPending}
            error={groups.error}
            retry={() => {
              void groups.refetch();
            }}
            onClose={() => setFilterOpen(false)}
            onApply={(parts, activity, savedOnly) => {
              setBodyParts(parts);
              selectActivityType(activity);
              setBookmarkedOnly(savedOnly);
              setFilterOpen(false);
            }}
          />
        ) : null}
        {detailId !== null ? (
          <ExerciseDetails
            accountId={accountId}
            exerciseId={detailId}
            onClose={() => setDetailId(null)}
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

function ExercisePickerRow({
  item,
  adding,
  bookmarkPending,
  selected,
  atCapacity,
  onDetails,
  onToggle,
  onToggleBookmark,
}: Readonly<{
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
  const selectionVerb = selected
    ? { en: 'Deselect', es: 'Deseleccionar' }
    : { en: 'Select', es: 'Seleccionar' };
  const disabled = adding || (!selected && atCapacity);
  const bookmarkDisabled = adding || bookmarkPending;
  const bookmarkLabel = getTranslation(language)(
    item.bookmarked ? 'training.unsaveExercise' : 'training.saveExercise',
    { name: item.name },
  );
  return (
    <View
      style={[
        ui.row,
        {
          padding: spacing['space-2'],
          borderRadius: radii['radius-lg'],
          backgroundColor: p['surface-200'],
          borderWidth: 1,
          borderColor: selected ? p.brand : p['surface-200'],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={getTranslation(language)('dynamicMessages.detailsFor_43fa13', {
          value1: item.name,
        })}
        disabled={adding}
        onPress={onDetails}
        style={[ui.row, { flex: 1 }]}
      >
        <View
          style={{
            width: 96,
            height: 96,
            borderRadius: radii['radius-md'],
            overflow: 'hidden',
            backgroundColor: p['surface-300'],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {item.image_url ? (
            <Image
              source={{ uri: item.image_url }}
              resizeMode="contain"
              style={{ width: '100%', height: '100%' }}
              accessibilityLabel={item.name}
            />
          ) : (
            <Feather name="activity" size={32} color={p['ink-muted']} />
          )}
        </View>
        <View style={{ flex: 1, gap: spacing['space-1'] }}>
          <Text style={[textStyles.label, { color: p.ink }]}>{item.name}</Text>
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {(
              item.body_parts?.map((part) => catalogueLabel(part, language)).join(' · ') ||
              getTranslation(language)('training.gymExercise_3b38a2')
            ).toLowerCase()}
          </Text>
        </View>
      </Pressable>
      <View style={{ gap: spacing['space-2'], alignItems: 'center' }}>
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
            width: sizes['tap-min'],
            height: sizes['tap-min'],
            borderRadius: radii['radius-pill'],
            backgroundColor: item.bookmarked ? p['brand-soft'] : p['surface-300'],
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${selectionVerb[language]} ${item.name}`}
          accessibilityState={{ selected, disabled }}
          disabled={disabled}
          onPress={onToggle}
          style={{
            width: sizes['tap-min'],
            height: sizes['tap-min'],
            borderRadius: radii['radius-pill'],
            backgroundColor: selected ? p.brand : p['brand-soft'],
            alignItems: 'center',
            justifyContent: 'center',
            opacity: disabled ? 0.55 : 1,
          }}
        >
          <Feather
            name={selected ? 'check' : 'plus'}
            size={24}
            color={selected ? p['on-brand'] : p['brand-ink']}
          />
        </Pressable>
      </View>
    </View>
  );
}

function ExerciseCatalogueHeader({
  activityType,
  onClearActivity,
  bookmarkedOnly,
  onClearBookmarked,
  bookmarkError,
  search,
  setSearch,
  setName,
  bodyParts,
  setBodyParts,
  setFilterOpen,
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
  bookmarkError: boolean;
  search: string;
  setSearch: (value: string) => void;
  setName: (value: string) => void;
  bodyParts: string[];
  setBodyParts: React.Dispatch<React.SetStateAction<string[]>>;
  setFilterOpen: (open: boolean) => void;
  onClose: () => void;
  adding: boolean;
  pending: boolean;
  error: Error | null;
  onRetry: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const es = language === 'es';
  const activeFilterCount =
    bodyParts.length + (activityType === 'all' ? 0 : 1) + (bookmarkedOnly ? 1 : 0);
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
        <View style={ui.row}>
          <Text
            accessibilityRole="header"
            style={[textStyles['title-md'], { color: p.ink, flex: 1 }]}
          >
            {getTranslation(language)('training.addExercise_89dbcf')}
          </Text>
          <IconButton
            icon="x"
            label={getTranslation(language)('training.closeExercisePicker_b009b6')}
            onPress={onClose}
            disabled={adding}
          />
        </View>
        <View style={ui.row}>
          <TextField
            containerStyle={{ flex: 1 }}
            leading={<Feather name="search" size={20} color={p['ink-muted']} />}
            trailing={
              search ? (
                <IconButton
                  icon="x"
                  label={getTranslation(language)('training.clearExerciseSearch_6e8166')}
                  onPress={() => {
                    setSearch('');
                    setName('');
                  }}
                />
              ) : null
            }
            accessibilityLabel={getTranslation(language)('training.searchExercises_17d7ef')}
            placeholder={getTranslation(language)('training.searchByName_27f10c')}
            maxLength={200}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            onSubmitEditing={() => setName(search.trim())}
          />
          <IconButton
            icon="sliders"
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
                  padding: spacing['space-3'],
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['brand-soft'],
                },
              ]}
            >
              <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
                {activeActivityLabel}
              </Text>
              <Feather name="x" size={16} color={p['brand-ink']} />
            </Pressable>
          ) : null}
          {bookmarkedOnly ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={getTranslation(language)('training.removeSavedFilter')}
              onPress={onClearBookmarked}
              style={[
                ui.row,
                {
                  minHeight: sizes['tap-min'],
                  padding: spacing['space-3'],
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['brand-soft'],
                },
              ]}
            >
              <Ionicons name="bookmark" size={16} color={p['brand-ink']} />
              <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
                {getTranslation(language)('training.saved')}
              </Text>
              <Feather name="x" size={16} color={p['brand-ink']} />
            </Pressable>
          ) : null}
          {activityType !== 'cardio' ? (
            <CatalogueBodyPartBadges bodyParts={bodyParts} setBodyParts={setBodyParts} />
          ) : null}
          {bodyParts.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={getTranslation(language)(
                'training.clearAllBodyPartFilters_87ef3e',
              )}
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
                {getTranslation(language)('training.clearAll_715244')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {bookmarkError ? (
        <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
          {getTranslation(language)('training.couldNotUpdateBookmark')}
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
  pickerInstance: string,
  activityRevision: number,
) {
  return [
    'training',
    accountId,
    'exercises',
    bodyParts,
    name,
    activityType,
    bookmarkedOnly,
    pickerInstance,
    activityRevision,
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
      <Button title={title} onPress={onSubmit} disabled={adding} icon="plus" />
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
                padding: spacing['space-3'],
                borderRadius: radii['radius-pill'],
                backgroundColor: p['brand-soft'],
              },
            ]}
          >
            <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
              {catalogueLabel(part, language).toLowerCase()}
            </Text>
            <Feather name="x" size={16} color={p['brand-ink']} />
          </Pressable>
        ))
      )}
    </>
  );
}
