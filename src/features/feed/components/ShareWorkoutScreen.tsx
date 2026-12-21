import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { Feather } from '@expo/vector-icons';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type * as ImagePicker from 'expo-image-picker';
import React, { useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMaxImageUploadMb } from '@/config/environment';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { AnchoredPicker } from '@/components/AnchoredPicker';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { TextField } from '@/components/TextField';
import { roundRange } from '@/features/leagues/scoreDisplay';
import type { ComposeLeagueResult } from '@/features/leagues/schemas';
import { IconButton, Loading, ui } from '@/features/training/components/ui';
import { SessionWorkoutDetailModal } from '@/features/training/components/SessionWorkoutDetail';
import { ApiError } from '@/services/apiClient';
import { filterPickedImages, pickMultipleImages } from '@/services/imagePicker';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { feedApi, type PostInput, type PostPhoto } from '../api';
import { leagueResultOptionsKey, workoutOptionsKey } from '../cache';
import { partnerNames } from './PostCard';
import {
  MAX_POST_CAPTION,
  MAX_POST_DESCRIPTION,
  MAX_POST_IMAGES,
  type LeaguePostType,
  type LeagueResultSummary,
  type Post,
  type PostVisibility,
  type WorkoutSummary,
} from '../schemas';
import { DiscardDialog } from './DiscardDialog';
import { LeagueResultCard } from './LeagueResultCard';

type ShareWorkoutScreenProps = Readonly<{
  accountId: number;
  initialSessionId?: number | null;
  initialLeagueResult?: ComposeLeagueResult | null;
  active: boolean;
  onClose: () => void;
  onShared: (post: Post) => void;
}>;

export function ShareWorkoutScreen({
  accountId,
  initialSessionId,
  initialLeagueResult,
  active,
  onClose,
  onShared,
}: ShareWorkoutScreenProps) {
  const language = useLanguage();
  const t = getTranslation(language);

  const p = usePalette();
  const requestedSessionId = initialSessionId ?? null;
  const requestedResultId = initialLeagueResult?.resultId ?? null;
  const workouts = useQuery({
    queryKey: [...workoutOptionsKey(accountId), requestedSessionId],
    queryFn: ({ signal }) => feedApi.workoutOptions(requestedSessionId, signal),
  });
  const leagueResults = useQuery({
    queryKey: [...leagueResultOptionsKey(accountId), requestedResultId],
    queryFn: ({ signal }) => feedApi.leagueResultOptions(requestedResultId, signal),
  });
  const [chosen, setChosen] = useState<WorkoutSummary | null>();
  const [chosenLeagueResult, setChosenLeagueResult] = useState<LeagueResultSummary | null>();
  const [visibility, setVisibility] = useState<PostVisibility>(
    initialLeagueResult ? 'LEAGUE' : 'FRIENDS',
  );
  const [detailSessionId, setDetailSessionId] = useState<number | null>(null);
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PostPhoto[]>([]);
  const [together, setTogether] = useState(true);
  const [error, setError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const selected = chosen === undefined ? (workouts.data?.selected ?? null) : chosen;
  const selectedLeagueResult =
    chosenLeagueResult === undefined ? (leagueResults.data?.selected ?? null) : chosenLeagueResult;
  const unresolvedSelection = requestedSessionId !== null && chosen === undefined && !workouts.data;
  const unresolvedLeagueSelection =
    requestedResultId !== null && chosenLeagueResult === undefined && !leagueResults.data;
  // Kinetix-041: a post that shows the workout was done together in a Jam is always public.
  const jamPost = !selectedLeagueResult && together && Boolean(selected?.jam?.partners.length);
  const effectiveVisibility: PostVisibility = jamPost
    ? 'PUBLIC'
    : visibility === 'LEAGUE' && !selectedLeagueResult
      ? 'FRIENDS'
      : visibility;
  const isPenaltyPost = Boolean(
    selectedLeagueResult?.selected_penalty &&
    (initialLeagueResult?.mode === 'penalty' || selectedLeagueResult.author_is_loser),
  );
  const canShare =
    !unresolvedSelection &&
    !unresolvedLeagueSelection &&
    Boolean(
      selected || selectedLeagueResult || caption.trim() || description.trim() || photos.length,
    );

  const dirty =
    caption.length > 0 ||
    description.length > 0 ||
    photos.length > 0 ||
    (selected?.session_id ?? null) !== (workouts.data?.selected?.session_id ?? null) ||
    (selectedLeagueResult?.result_id ?? null) !== (leagueResults.data?.selected?.result_id ?? null);

  function selectWorkoutOption(workout: WorkoutSummary | null) {
    setChosen(workout);
    if (workout) {
      setChosenLeagueResult(null);
      if (visibility === 'LEAGUE') setVisibility('FRIENDS');
    }
  }

  function selectLeagueResultOption(result: LeagueResultSummary | null) {
    setChosenLeagueResult(result);
    if (result) {
      setChosen(null);
    } else if (visibility === 'LEAGUE') {
      setVisibility('FRIENDS');
    }
  }

  function back() {
    if (busy.current) return;
    if (detailSessionId !== null) setDetailSessionId(null);
    else if (dirty) setDiscardOpen(true);
    else onClose();
  }

  useHardwareBack(
    () => {
      back();
      return true;
    },
    active && !discardOpen && detailSessionId === null,
  );

  async function pickPhotos() {
    setPhotoError('');
    const room = MAX_POST_IMAGES - photos.length;
    if (room <= 0) return;
    const result = await pickMultipleImages({ selectionLimit: room, quality: 0.85 });
    if (result.kind === 'canceled') return;
    if (result.kind === 'error') {
      setPhotoError(
        t(
          result.reason === 'permission_denied'
            ? 'socialAdditional.photoAccessIsNeededAllowAccess_ad01e6'
            : 'socialAdditional.couldNotOpenYourPhotosTry_1be001',
        ),
      );
      return;
    }
    setPhotos((current) => [...current, ...result.accepted].slice(0, MAX_POST_IMAGES));
    if (result.rejected) {
      setPhotoError(
        t('socialAdditional.rejectedPhotos', {
          count: result.rejected,
          maxMb: getMaxImageUploadMb(),
        }),
      );
    }
  }

  async function share() {
    if (busy.current || !canShare) return;
    busy.current = true;
    setPending(true);
    setError('');
    let post: Post;
    const payload = buildPostPayload({
      selected,
      selectedLeagueResult,
      isPenaltyPost,
      caption,
      description,
      visibility: effectiveVisibility,
      photos,
      jamId: jamPost && selected?.jam ? selected.jam.id : null,
    });
    try {
      post = await feedApi.create(payload);
    } catch (error_) {
      // Keep every entered value so the person can correct and retry.
      setError(shareErrorMessage(error_, language, Boolean(selectedLeagueResult)));
      if (error_ instanceof ApiError && error_.status === 409) {
        if (selectedLeagueResult) void leagueResults.refetch();
        else void workouts.refetch();
      }
      busy.current = false;
      setPending(false);
      return;
    }
    busy.current = false;
    // The parent closes this screen; no state updates may follow.
    onShared(post);
  }

  const audienceHint = audienceHintText(
    effectiveVisibility,
    selectedLeagueResult?.league_name ?? null,
    language,
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <View
        style={ui.screen}
        aria-hidden={discardOpen || detailSessionId !== null}
        accessibilityElementsHidden={discardOpen || detailSessionId !== null}
        importantForAccessibility={
          discardOpen || detailSessionId !== null ? 'no-hide-descendants' : 'auto'
        }
      >
        <PageHeader
          sticky
          title={t('socialAdditional.newPost_6d3cf1')}
          backLabel={t('socialAdditional.backToFeed_d3d2e0')}
          navigationLabel={t('navigation.home')}
          onBack={back}
          disabled={pending}
        />
        <KeyboardAvoidingView
          style={ui.screen}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
        >
          <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
            <View style={ui.gap}>
              <Text nativeID="caption-label" style={[textStyles['title-md'], { color: p.ink }]}>
                {t('socialAdditional.caption_30b86d')}
              </Text>
              <TextField
                accessibilityLabel={t('socialAdditional.caption_30b86d')}
                accessibilityLabelledBy="caption-label"
                placeholder={t('socialAdditional.addAShortCaption_e144e0')}
                value={caption}
                onChangeText={setCaption}
                maxLength={MAX_POST_CAPTION}
                editable={!pending}
              />
            </View>

            <View style={ui.gap}>
              <Text nativeID="description-label" style={[textStyles['title-md'], { color: p.ink }]}>
                {t('socialAdditional.description_1a7d6f')}
              </Text>
              <TextField
                accessibilityLabel={t('socialAdditional.description_1a7d6f')}
                accessibilityLabelledBy="description-label"
                placeholder={t('socialAdditional.howDidItGo_3f223b')}
                value={description}
                onChangeText={setDescription}
                maxLength={MAX_POST_DESCRIPTION}
                multiline
                editable={!pending}
                inputStyle={{ minHeight: 96, textAlignVertical: 'top' }}
              />
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'], textAlign: 'right' }]}>
                {description.length}/{MAX_POST_DESCRIPTION}
              </Text>
            </View>

            {requestedResultId !== null ||
            selectedLeagueResult !== null ||
            Boolean(leagueResults.data?.items.length) ? (
              <LeagueResultPicker
                leagueResults={leagueResults}
                selected={selectedLeagueResult}
                isPenalty={isPenaltyPost}
                unresolvedSelection={unresolvedLeagueSelection}
                alreadySharedSelection={
                  requestedResultId !== null && Boolean(leagueResults.data?.selected_already_shared)
                }
                unavailableSelection={
                  requestedResultId !== null &&
                  Boolean(leagueResults.data) &&
                  leagueResults.data?.selected === null &&
                  !leagueResults.data?.selected_already_shared
                }
                pending={pending}
                onSelect={selectLeagueResultOption}
              />
            ) : null}

            {!selectedLeagueResult ? (
              <WorkoutPicker
                workouts={workouts}
                selected={selected}
                unresolvedSelection={unresolvedSelection}
                unavailableSelection={
                  requestedSessionId !== null && workouts.data?.selected === null
                }
                pending={pending}
                onPreview={setDetailSessionId}
                onSelect={selectWorkoutOption}
              />
            ) : null}
            {!selectedLeagueResult && selected?.jam?.partners.length ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: together, disabled: pending }}
                disabled={pending}
                onPress={() => setTogether(!together)}
                style={[styles.together, { backgroundColor: p['surface-200'] }]}
              >
                <Feather
                  name={together ? 'check-square' : 'square'}
                  size={22}
                  color={together ? p['brand-ink'] : p['ink-muted']}
                />
                <Text style={[textStyles.body, { color: p.ink, flex: 1 }]}>
                  {getTranslation(language)('feed.showThatYouTrainedWith', {
                    names: partnerNames(selected.jam.partners),
                  })}
                </Text>
              </Pressable>
            ) : null}

            <PostPhotos
              photos={photos}
              pending={pending}
              photoError={photoError}
              onPick={() => void pickPhotos()}
              onRemove={(position) => {
                setPhotos((current) => current.filter((_, index) => index !== position));
              }}
            />

            {jamPost ? (
              <View
                testID="jam-public-warning"
                style={[styles.together, { backgroundColor: p['surface-200'] }]}
              >
                <Feather name="globe" size={22} color={p['brand-ink']} />
                <View style={{ flex: 1 }}>
                  <Text style={[textStyles['title-md'], { color: p.ink }]}>
                    {t('feed.jamPostsArePublic')}
                  </Text>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {t('feed.jamPostsArePublicHint')}
                  </Text>
                </View>
              </View>
            ) : (
              <>
                <AudiencePicker
                  visibility={effectiveVisibility}
                  leagueName={selectedLeagueResult?.league_name ?? null}
                  pending={pending}
                  onSelect={setVisibility}
                />
                <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                  {audienceHint}
                </Text>
              </>
            )}

            {error ? (
              <Text accessibilityRole="alert" style={{ color: p.danger }}>
                {error}
              </Text>
            ) : null}
            <AppAction
              label={
                pending ? t('socialAdditional.sharing_f88745') : t('socialAdditional.share_50b8b4')
              }
              variant="primary"
              disabled={pending || !canShare}
              onPress={() => {
                void share();
              }}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
      <DiscardDialog
        visible={discardOpen}
        title={t('socialAdditional.discardThisPost_8aae79')}
        keepLabel={t('socialAdditional.keepEditing_ba7ea4')}
        discardLabel={t('socialAdditional.discard_671592')}
        onKeep={() => setDiscardOpen(false)}
        onDiscard={onClose}
      />
      {detailSessionId !== null ? (
        <SessionWorkoutDetailModal
          accountId={accountId}
          sessionId={detailSessionId}
          backLabel={t('socialAdditional.backToNewPost_36b7ab')}
          onBack={() => setDetailSessionId(null)}
          showShare={false}
          editable={false}
        />
      ) : null}
    </SafeAreaView>
  );
}

type PickedAsset = ImagePicker.ImagePickerAsset;

/** Keeps supported images up to the configured size limit and counts the rest. */
export function acceptPhotos(assets: readonly PickedAsset[]): {
  accepted: PostPhoto[];
  rejected: number;
} {
  return filterPickedImages(assets);
}

function WorkoutPicker({
  workouts,
  selected,
  unresolvedSelection,
  unavailableSelection,
  pending,
  onPreview,
  onSelect,
}: Readonly<{
  workouts: UseQueryResult<Awaited<ReturnType<typeof feedApi.workoutOptions>>>;
  selected: WorkoutSummary | null;
  unresolvedSelection: boolean;
  unavailableSelection: boolean;
  pending: boolean;
  onPreview: (sessionId: number) => void;
  onSelect: (workout: WorkoutSummary | null) => void;
}>) {
  const language = useLanguage();

  const p = usePalette();
  const recent = workouts.data?.items ?? [];
  return (
    <View style={ui.gap}>
      <Text style={[textStyles['title-md'], { color: p.ink }]}>
        {getTranslation(language)('socialAdditional.workoutOptional_8aef2f')}
      </Text>
      <AnchoredPicker
        selection={selected?.session_id ?? null}
        options={[
          { value: null, label: getTranslation(language)('socialAdditional.noWorkout_13744e') },
          ...recent.map((workout) => ({
            value: workout.session_id,
            label: workout.title,
            detail: new Date(workout.ended_at).toLocaleString(language),
            action: {
              label: getTranslation(language)('socialAdditional.preview_bc3f4c', {
                value1: workout.title,
              }),
              icon: 'eye-outline' as const,
              onPress: () => onPreview(workout.session_id),
            },
          })),
        ]}
        onSelect={(id) => onSelect(recent.find((workout) => workout.session_id === id) ?? null)}
        labelPrefix={getTranslation(language)('socialAdditional.workoutToShare_c75504')}
        fallbackLabel={
          selected?.title ?? getTranslation(language)('socialAdditional.noWorkout_13744e')
        }
        closeLabel={getTranslation(language)('socialAdditional.closeWorkoutMenu_14a2e5')}
        menuTestId="post-workout-menu"
        icon="barbell-outline"
        disabled={pending}
        showTriggerDetail={false}
        triggerAction={
          selected
            ? {
                label: getTranslation(language)('socialAdditional.previewWorkout_fca315'),
                icon: 'eye-outline',
                onPress: () => onPreview(selected.session_id),
              }
            : null
        }
        menuFooter={
          <WorkoutMenuStatus
            loading={workouts.isPending}
            empty={Boolean(workouts.data && !recent.length)}
          />
        }
      />
      {unresolvedSelection && workouts.isPending ? <Loading /> : null}
      {unavailableSelection ? (
        <Text accessibilityRole="alert" style={{ color: p['ink-muted'] }}>
          {getTranslation(language)('socialAdditional.theWorkoutYouOpenedIsUnavailable_a589d1')}
        </Text>
      ) : null}
      {workouts.isError ? (
        <View style={ui.gap}>
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            {getTranslation(language)('socialAdditional.couldNotLoadYourWorkouts_58731b')}
          </Text>
          <AppAction
            label={getTranslation(language)('socialAdditional.retry_95b6f5')}
            variant="neutral"
            onPress={() => void workouts.refetch()}
          />
        </View>
      ) : null}
    </View>
  );
}

function PostPhotos({
  photos,
  pending,
  photoError,
  onPick,
  onRemove,
}: Readonly<{
  photos: readonly PostPhoto[];
  pending: boolean;
  photoError: string;
  onPick: () => void;
  onRemove: (position: number) => void;
}>) {
  const language = useLanguage();

  const p = usePalette();
  const [photoInfoOpen, setPhotoInfoOpen] = useState(false);
  return (
    <View style={ui.gap}>
      <View style={ui.row}>
        <Text style={[textStyles['title-md'], { color: p.ink }]}>
          {getTranslation(language)('socialAdditional.photos_e1cdfd')} · {photos.length}/
          {MAX_POST_IMAGES}
        </Text>
        <IconButton
          icon="info"
          label={getTranslation(language)('socialAdditional.photoRequirements_da972c')}
          bare
          expanded={photoInfoOpen}
          onPress={() => setPhotoInfoOpen(!photoInfoOpen)}
        />
      </View>
      {photoInfoOpen ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyles['body-sm'], { color: p['ink-muted'] }]}
        >
          {getTranslation(language)('socialAdditional.photoRequirementsNote', {
            maxMb: getMaxImageUploadMb(),
          })}
        </Text>
      ) : null}
      <View style={styles.photos}>
        {photos.map((photo, position) => (
          <View key={`${photo.uri}-${position}`} style={styles.thumbnail}>
            <Image
              accessibilityLabel={getTranslation(language)(
                'socialAdditional.selectedPhoto_079da1',
                { value1: position + 1 },
              )}
              source={{ uri: photo.uri }}
              style={[StyleSheet.absoluteFill, { borderRadius: radii['radius-md'] }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={getTranslation(language)('socialAdditional.removePhoto_03a3f5', {
                value1: position + 1,
              })}
              disabled={pending}
              onPress={() => onRemove(position)}
              style={[styles.remove, { backgroundColor: p['surface-300'] }]}
            >
              <Feather name="x" size={18} color={p.ink} />
            </Pressable>
          </View>
        ))}
        {photos.length < MAX_POST_IMAGES ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={getTranslation(language)('socialAdditional.addPhotos_ddc69d')}
            disabled={pending}
            onPress={onPick}
            style={[
              styles.thumbnail,
              styles.add,
              { backgroundColor: p['brand-soft'], borderColor: p['line-strong'] },
            ]}
          >
            <Feather name="plus" size={26} color={p['brand-ink']} />
            <Text style={[textStyles.label, { color: p['brand-ink'] }]}>
              {getTranslation(language)('socialAdditional.add_8d5f06')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {photoError ? (
        <Text accessibilityRole="alert" style={{ color: p.danger }}>
          {photoError}
        </Text>
      ) : null}
    </View>
  );
}

function WorkoutMenuStatus({ loading, empty }: Readonly<{ loading: boolean; empty: boolean }>) {
  const language = useLanguage();

  const p = usePalette();
  if (loading) return <Loading />;
  if (!empty) return null;
  return (
    <Text style={[textStyles['body-sm'], { color: p['ink-muted'], padding: spacing['space-2'] }]}>
      {getTranslation(language)('socialAdditional.noFinishedWorkoutsAvailableToShare_78a601')}
    </Text>
  );
}

function LeagueResultPicker({
  leagueResults,
  selected,
  isPenalty,
  unresolvedSelection,
  alreadySharedSelection,
  unavailableSelection,
  pending,
  onSelect,
}: Readonly<{
  leagueResults: UseQueryResult<Awaited<ReturnType<typeof feedApi.leagueResultOptions>>>;
  selected: LeagueResultSummary | null;
  isPenalty: boolean;
  unresolvedSelection: boolean;
  alreadySharedSelection: boolean;
  unavailableSelection: boolean;
  pending: boolean;
  onSelect: (result: LeagueResultSummary | null) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const items = leagueResults.data?.items ?? [];
  const options =
    selected && !items.some((item) => item.result_id === selected.result_id)
      ? [selected, ...items]
      : items;

  return (
    <View style={ui.gap}>
      <Text style={[textStyles['title-md'], { color: p.ink }]}>
        {t('leaguePosts.leagueResultOptional')}
      </Text>
      <AnchoredPicker
        selection={selected?.result_id ?? null}
        options={[
          { value: null, label: t('leaguePosts.noLeagueResult') },
          ...options.map((item) => ({
            value: item.result_id,
            label: item.league_name,
            detail: roundRange(item.start_at, item.end_at, item.timezone ?? 'UTC', language),
          })),
        ]}
        onSelect={(id) => onSelect(options.find((item) => item.result_id === id) ?? null)}
        labelPrefix={t('leaguePosts.leagueResultToShare')}
        fallbackLabel={selected?.league_name ?? t('leaguePosts.noLeagueResult')}
        closeLabel={t('leaguePosts.closeLeagueResultMenu')}
        menuTestId="post-league-result-menu"
        icon={isPenalty ? 'flame-outline' : 'trophy-outline'}
        disabled={pending}
        showTriggerDetail={false}
        menuFooter={
          <LeagueResultMenuStatus
            loading={leagueResults.isPending}
            empty={Boolean(leagueResults.data && !options.length)}
          />
        }
      />
      {selected ? <LeagueResultCard summary={selected} isPenalty={isPenalty} /> : null}
      {unresolvedSelection && leagueResults.isPending ? <Loading /> : null}
      {alreadySharedSelection ? (
        <Text accessibilityRole="alert" style={{ color: p['ink-muted'] }}>
          {t('leaguePosts.leagueResultAlreadyShared')}
        </Text>
      ) : null}
      {unavailableSelection ? (
        <Text accessibilityRole="alert" style={{ color: p['ink-muted'] }}>
          {t('leaguePosts.leagueResultUnavailable')}
        </Text>
      ) : null}
      {leagueResults.isError ? (
        <View style={ui.gap}>
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            {t('leaguePosts.couldNotLoadLeagueResults')}
          </Text>
          <AppAction
            label={t('socialAdditional.retry_95b6f5')}
            variant="neutral"
            onPress={() => void leagueResults.refetch()}
          />
        </View>
      ) : null}
    </View>
  );
}

function AudiencePicker({
  visibility,
  leagueName,
  pending,
  onSelect,
}: Readonly<{
  visibility: PostVisibility;
  leagueName: string | null;
  pending: boolean;
  onSelect: (visibility: PostVisibility) => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const options: { value: PostVisibility; label: string }[] = [
    ...(leagueName
      ? [
          {
            value: 'LEAGUE' as const,
            label: t('leaguePosts.audienceLeagueNamed', { name: leagueName }),
          },
        ]
      : []),
    { value: 'FRIENDS', label: t('leaguePosts.audience_FRIENDS') },
    { value: 'PUBLIC', label: t('leaguePosts.audience_PUBLIC') },
    { value: 'PRIVATE', label: t('leaguePosts.audience_PRIVATE') },
  ];
  const fallbackLabel =
    visibility === 'LEAGUE' && leagueName
      ? t('leaguePosts.audienceLeagueNamed', { name: leagueName })
      : t(`leaguePosts.audience_${visibility}`);

  return (
    <View style={ui.gap}>
      <Text style={[textStyles['title-md'], { color: p.ink }]}>{t('leaguePosts.audience')}</Text>
      <AnchoredPicker
        selection={visibility}
        options={options}
        onSelect={onSelect}
        labelPrefix={t('leaguePosts.audienceToShare')}
        fallbackLabel={fallbackLabel}
        closeLabel={t('leaguePosts.closeAudienceMenu')}
        menuTestId="post-audience-menu"
        icon={audienceIcon(visibility)}
        disabled={pending}
        showTriggerDetail={false}
      />
    </View>
  );
}

function audienceHintText(
  visibility: PostVisibility,
  leagueName: string | null,
  language: 'en' | 'es',
) {
  const t = getTranslation(language);
  if (visibility === 'LEAGUE' && leagueName)
    return t('leaguePosts.audienceHint_LEAGUE', { name: leagueName });
  if (visibility === 'PUBLIC') return t('leaguePosts.audienceHint_PUBLIC');
  if (visibility === 'PRIVATE') return t('leaguePosts.audienceHint_PRIVATE');
  return t('socialAdditional.yourFriendsWillSeeThisPost_41a739');
}

function buildPostPayload({
  selected,
  selectedLeagueResult,
  isPenaltyPost,
  caption,
  description,
  visibility,
  photos,
  jamId,
}: Readonly<{
  selected: WorkoutSummary | null;
  selectedLeagueResult: LeagueResultSummary | null;
  isPenaltyPost: boolean;
  caption: string;
  description: string;
  visibility: PostVisibility;
  photos: readonly PostPhoto[];
  jamId: number | null;
}>): PostInput {
  if (!selectedLeagueResult) {
    return {
      trainingSessionId: selected?.session_id ?? null,
      caption,
      description,
      visibility,
      photos,
      ...(jamId === null ? {} : { jamId }),
    };
  }
  const postType: LeaguePostType = isPenaltyPost ? 'LEAGUE_PENALTY' : 'LEAGUE_RESULT';
  return {
    trainingSessionId: null,
    leagueId: selectedLeagueResult.league_id,
    leagueResultId: selectedLeagueResult.result_id,
    postType,
    caption,
    description,
    visibility,
    photos,
  };
}

function LeagueResultMenuStatus({
  loading,
  empty,
}: Readonly<{ loading: boolean; empty: boolean }>) {
  const language = useLanguage();
  const p = usePalette();
  if (loading) return <Loading />;
  if (!empty) return null;
  return (
    <Text style={[textStyles['body-sm'], { color: p['ink-muted'], padding: spacing['space-2'] }]}>
      {getTranslation(language)('leaguePosts.noLeagueResultsAvailable')}
    </Text>
  );
}

function audienceIcon(visibility: PostVisibility) {
  switch (visibility) {
    case 'LEAGUE':
      return 'trophy-outline' as const;
    case 'PUBLIC':
      return 'globe-outline' as const;
    case 'PRIVATE':
      return 'lock-closed-outline' as const;
    default:
      return 'people-outline' as const;
  }
}

const SHARE_STATUS_KEYS: Record<number, Parameters<ReturnType<typeof getTranslation>>[0]> = {
  415: 'socialAdditional.useSupportedImagePhotos',
  422: 'socialAdditional.addACaptionDescriptionPhotoOr_4f9c6c',
  503: 'socialAdditional.photoUploadIsUnavailableRightNow_285c89',
  401: 'socialAdditional.yourAccountCannotShareRightNow_6b9e4c',
  403: 'socialAdditional.yourAccountCannotShareRightNow_6b9e4c',
};

export function shareErrorMessage(
  error: unknown,
  language: 'en' | 'es' = 'en',
  isLeagueResult = false,
) {
  const t = getTranslation(language);
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return t(
        isLeagueResult
          ? 'leaguePosts.alreadySharedError'
          : 'socialAdditional.youAlreadySharedThisWorkoutChoose_f81769',
      );
    }
    if (error.status === 413) {
      return t('socialAdditional.photosAreTooLarge', {
        maxCount: MAX_POST_IMAGES,
        maxMb: getMaxImageUploadMb(),
      });
    }
    const key = SHARE_STATUS_KEYS[error.status];
    if (key) return t(key);
  }
  return t('socialAdditional.couldNotShareYourPostYour_9b1fb4');
}

const styles = StyleSheet.create({
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing['space-3'] },
  together: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
    padding: spacing['space-3'],
    borderRadius: radii['radius-md'],
  },
  thumbnail: { width: 88, height: 88, borderRadius: radii['radius-md'] },
  remove: {
    position: 'absolute',
    top: -spacing['space-2'],
    right: -spacing['space-2'],
    width: sizes['tap-min'],
    height: sizes['tap-min'],
    borderRadius: radii['radius-pill'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-1'],
  },
});
