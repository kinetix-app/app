import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader, screenContentStyle } from '@/components/ScreenHeader';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { TextField } from '@/components/TextField';
import { ApiError } from '@/services/apiClient';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { leaguesApi } from '../api';
import {
  createSchema,
  descriptionLimit,
  invitationToken,
  legacyScoringRules,
  nameSchema,
  type RoundFrequency,
  type ScoringRules,
  type ScoreHistoryMember,
} from '../schemas';
import { sameScoringRules } from '../scoringRules';
import { LeagueAction, LeagueCard, LeagueIconButton, leagueStyles } from './LeagueUI';
import { LeagueAvatar } from './LeagueAvatar';
import { LeagueDialog } from './LeagueDialog';
import { LeagueInvitationCard } from './LeagueInvitationCard';
import { LeagueShareInvitation } from './LeagueShareInvitation';
import { LeagueInformation } from './LeagueInformation';
import { LeaguePageHeader } from './LeaguePageHeader';
import { LeagueFrequencyPicker } from './LeagueFrequencyPicker';
import { LeagueTimezonePicker } from './LeagueTimezonePicker';
import { leagueConfigurationForm } from './leaguePicture';
import { LeaguePictureEditor, type LeaguePictureDraft } from './LeaguePictureEditor';
import { LeagueResults } from './LeagueResults';
import { LeagueScoreHistory } from './LeagueScoreHistory';
import { LeagueScoringSettings } from './LeagueScoringSettings';
import { LeagueStandings } from './LeagueStandings';

type LeagueListItemData = Awaited<ReturnType<typeof leaguesApi.list>>[number];

function leagueMemberNoun(count: number, language: 'en' | 'es') {
  return getTranslation(language)('socialAdditional.memberNoun', { count });
}

function LeagueListItem({
  accountId,
  league,
  onPress,
}: Readonly<{ accountId: number; league: LeagueListItemData; onPress: () => void }>) {
  const language = useLanguage();

  const p = usePalette();
  const position = league.current_week_position;
  let rankHint: string;
  let rankText: string;
  if (position === null) {
    rankHint = getTranslation(language)('leagues.roundRankUnavailable');
    rankText = rankHint;
  } else {
    rankHint = getTranslation(language)('leagues.roundRankHint', { position });
    rankText = getTranslation(language)('leagues.roundRankText', { position });
  }
  const hintVerb = getTranslation(language)('leagues.opensLeagueStandings');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={league.name}
      accessibilityHint={`${rankHint}, ${league.member_count} ${leagueMemberNoun(league.member_count, language)}. ${hintVerb}`}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
    >
      <LeagueCard>
        <View style={leagueStyles.row}>
          <LeagueAvatar
            accountId={accountId}
            path={league.picture_url}
            name={league.name}
            size={52}
          />
          <View style={{ flex: 1, minWidth: 0, gap: spacing['space-1'] }}>
            <Text style={[textStyles['title-md'], { color: p.ink }]}>{league.name}</Text>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                columnGap: spacing['space-3'],
                rowGap: spacing['space-1'],
              }}
            >
              <Text
                style={[
                  textStyles['body-sm'],
                  {
                    color: position === null ? p['ink-muted'] : p['brand-ink'],
                    fontVariant: ['tabular-nums'],
                  },
                ]}
              >
                {rankText}
              </Text>
              <Text
                style={[
                  textStyles['body-sm'],
                  { color: p['ink-muted'], fontVariant: ['tabular-nums'] },
                ]}
              >
                {league.member_count} {leagueMemberNoun(league.member_count, language)}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={p['ink-muted']} />
        </View>
      </LeagueCard>
    </Pressable>
  );
}

function message(error: unknown, language: 'en' | 'es') {
  if (error instanceof ApiError) return leagueErrorMessage(error.status, language);
  return getTranslation(language)('leagues.somethingWentWrongPleaseTryAgain');
}

function leagueErrorMessage(status: number, language: 'en' | 'es') {
  if (status === 410) return getTranslation(language)('leagues.thisInvitationHasExpired');
  if (status === 404) return getTranslation(language)('leagues.leagueOrInvitationNotFound');
  if (status === 403) return getTranslation(language)('leagues.onlyALeagueAdminCanDoThat');
  return getTranslation(language)('leagues.somethingWentWrongPleaseTryAgain');
}

function handlesLeagueBack(
  active: boolean,
  detailOpen: boolean,
  information: boolean,
  hasData: boolean,
  isError: boolean,
) {
  return active && detailOpen && (information || !hasData || isError);
}

export function LeaguesScreen({
  accountId,
  initialInvitation,
  active = true,
  onDetailOpenChange,
}: Readonly<{
  accountId: number;
  initialInvitation?: string;
  active?: boolean;
  onDetailOpenChange?: (open: boolean) => void;
}>) {
  const language = useLanguage();

  const p = usePalette();
  const cache = useQueryClient();
  const key = ['leagues', accountId];
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<'list' | 'create'>('list');
  const [joinOpen, setJoinOpen] = useState(false);
  const [information, setInformation] = useState(false);
  const [historyMember, setHistoryMember] = useState<ScoreHistoryMember | null>(null);
  const [editing, setEditing] = useState(false);
  const [picture, setPicture] = useState<LeaguePictureDraft>();
  const detailOpen = selected !== null;
  useEffect(() => {
    onDetailOpenChange?.(detailOpen);
  }, [detailOpen, onDetailOpenChange]);
  const [pictureBusy, setPictureBusy] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState<string | null>(null);
  const [timezone, setTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [roundFrequency, setRoundFrequency] = useState<RoundFrequency>('weekly');
  const [scoringRules, setScoringRules] = useState<ScoringRules>(legacyScoringRules);
  const [input, setInput] = useState('');
  const [token, setToken] = useState(initialInvitation ?? '');
  const [error, setError] = useState('');
  const [invite, setInvite] = useState('');
  const list = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => leaguesApi.list(signal),
    enabled: active,
  });
  const detail = useQuery({
    queryKey: [...key, selected],
    queryFn: ({ signal }) => leaguesApi.detail(selected!, signal),
    enabled: selected !== null,
  });
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: key });
  };
  const create = useMutation({
    mutationFn: () =>
      leaguesApi.createConfiguration(
        leagueConfigurationForm(
          {
            name,
            timezone,
            description: description?.trim() || null,
            round_frequency: roundFrequency,
            scoring_rules: scoringRules,
          },
          picture ?? undefined,
        ),
      ),
    onSuccess: (league) => {
      refresh();
      setInformation(false);
      setSelected(league.id);
      setMode('list');
      setName('');
      setDescription(null);
      setPicture(undefined);
      setError('');
    },
    onError: (e) => setError(message(e, language)),
  });
  const save = useMutation({
    mutationFn: (leagueId: number) =>
      leaguesApi.saveConfiguration(
        leagueId,
        leagueConfigurationForm(
          {
            name,
            description: description?.trim() || null,
            remove_picture: picture === null,
            ...(detail.data?.creator_id === accountId &&
            roundFrequency !== detail.data.round_frequency
              ? { round_frequency: roundFrequency }
              : {}),
            ...(detail.data?.creator_id === accountId &&
            !sameScoringRules(scoringRules, detail.data.scoring_rules ?? legacyScoringRules)
              ? { scoring_rules: scoringRules }
              : {}),
          },
          picture ?? undefined,
        ),
      ),
    onSuccess: (league) => {
      cache.setQueryData([...key, league.id], league);
      refresh();
      setEditing(false);
      setPicture(undefined);
      setError('');
    },
    onError: (e) => setError(message(e, language)),
  });
  const generate = useMutation({
    mutationFn: () => leaguesApi.invite(selected!),
    onSuccess: (result) => {
      setInvite(Linking.createURL(`league-invitation/${encodeURIComponent(result.token)}`));
      setError('');
    },
    onError: (e) => setError(message(e, language)),
  });
  const preview = useQuery({
    queryKey: [...key, 'invitation', token],
    queryFn: ({ signal }) => leaguesApi.preview(token, signal),
    enabled: active && Boolean(token),
    retry: false,
    gcTime: 0,
  });
  function openInvitedLeague(id: number) {
    refresh();
    setInformation(false);
    setSelected(id);
    setMode('list');
    setInput('');
    setToken('');
    setError('');
  }
  const accept = useMutation({
    mutationFn: () => leaguesApi.accept(token),
    onSuccess: (league) => openInvitedLeague(league.id),
    onError: (e) => setError(message(e, language)),
  });
  const pending =
    create.isPending || save.isPending || generate.isPending || accept.isPending || pictureBusy;
  const button = (
    label: string,
    onPress: () => void,
    disabled = false,
    variant: 'primary' | 'positive' | 'neutral' = 'neutral',
  ) => <LeagueAction label={label} onPress={onPress} disabled={disabled} variant={variant} />;
  const field = (label: string, value: string, change: (value: string) => void) => (
    <View style={{ gap: spacing['space-2'] }}>
      <Text style={[textStyles.label, { color: p.ink }]}>{label}</Text>
      <TextField
        accessibilityLabel={label}
        value={value}
        onChangeText={change}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!pending}
      />
    </View>
  );
  const descriptionField = (value: string) => (
    <View style={{ gap: spacing['space-2'] }}>
      <Text style={[textStyles.label, { color: p.ink }]}>
        {getTranslation(language)('socialAdditional.leagueDescription_c87668')}
      </Text>
      <TextField
        accessibilityLabel={getTranslation(language)('socialAdditional.leagueDescription_c87668')}
        value={value}
        onChangeText={setDescription}
        multiline
        maxLength={descriptionLimit}
        editable={!pending}
        placeholder={getTranslation(language)('socialAdditional.whatIsYourLeagueAbout_584276')}
        inputStyle={{ minHeight: 88, textAlignVertical: 'top' }}
      />
    </View>
  );
  function back() {
    if (historyMember) {
      setHistoryMember(null);
      return;
    }
    if (pending) return;
    setPicture(undefined);
    setDescription(null);
    setError('');
    if (editing) {
      setEditing(false);
      return;
    }
    if (information) {
      setInformation(false);
      setName('');
      setError('');
      setInvite('');
      return;
    }
    refresh();
    setSelected(null);
    setMode('list');
    setName('');
    setError('');
    setInvite('');
    setToken('');
  }
  useHardwareBack(
    () => {
      back();
      return true;
    },
    handlesLeagueBack(active, detailOpen, information, Boolean(detail.data), detail.isError),
  );
  const leagueTitle =
    detail.data?.name ??
    list.data?.find((item) => item.id === selected)?.name ??
    getTranslation(language)('socialAdditional.league_5e61e1');
  const beginEdit = () => {
    if (detail.data?.role !== 'admin') return;
    setName(detail.data.name);
    setDescription(detail.data.description ?? '');
    setRoundFrequency(detail.data.round_frequency);
    setScoringRules(detail.data.scoring_rules ?? legacyScoringRules);
    setPicture(undefined);
    setError('');
    setEditing(true);
  };
  function openInformation() {
    setInformation(true);
    if (detail.isStale) void detail.refetch();
  }

  function renderHeader() {
    const informationSubtitle = information
      ? getTranslation(language)('socialAdditional.leagueInformation_368170')
      : undefined;
    const informationBackLabel = information
      ? getTranslation(language)('socialAdditional.backToLeague_945a6d')
      : getTranslation(language)('socialAdditional.backToLeagues_6a66d5');
    let navigationLabel = information
      ? getTranslation(language)('socialAdditional.standings_1527d5')
      : getTranslation(language)('socialAdditional.leagues_cb2765');
    if (editing) navigationLabel = getTranslation(language)('socialAdditional.cancel_a25d0b');
    if (selected !== null)
      return (
        <LeaguePageHeader
          key={selected}
          accountId={accountId}
          title={leagueTitle}
          picture={detail.data?.picture_url}
          subtitle={
            editing
              ? getTranslation(language)('socialAdditional.editLeague_6fa700')
              : informationSubtitle
          }
          backLabel={
            editing
              ? getTranslation(language)('socialAdditional.cancelEditing_be2d32')
              : informationBackLabel
          }
          onBack={back}
          disabled={pending}
          onOpen={!information && detail.data ? openInformation : undefined}
          enlargePicture={information && !editing}
          navigationLabel={navigationLabel}
          onEdit={information && !editing && detail.data?.role === 'admin' ? beginEdit : undefined}
        />
      );
    return renderListHeader();
  }

  function renderListHeader() {
    return (
      <ScreenHeader
        title={
          mode === 'create'
            ? getTranslation(language)('socialAdditional.createLeague_213b52')
            : 'FriendsLeague'
        }
        leading={
          mode !== 'list' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={getTranslation(language)('socialAdditional.backToLeagues_6a66d5')}
              onPress={back}
              disabled={pending}
              accessibilityState={{ disabled: pending }}
              style={{
                minWidth: sizes['tap-min'],
                minHeight: sizes['tap-min'],
                borderRadius: radii['radius-pill'],
                backgroundColor: p['surface-300'],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="arrow-back" size={24} color={p.ink} />
            </Pressable>
          ) : undefined
        }
      />
    );
  }

  function renderLeagueList() {
    if (list.isPending)
      return (
        <ActivityIndicator
          accessibilityLabel={getTranslation(language)('socialAdditional.loadingLeagues_f65649')}
        />
      );
    if (list.isError)
      return (
        <>
          {button(getTranslation(language)('socialAdditional.retry_95b6f5'), () => {
            void list.refetch();
          })}
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {getTranslation(language)('socialAdditional.couldNotLoadLeagues_fb5ce8')}
          </Text>
        </>
      );
    if (list.data?.length)
      return (
        <View style={leagueStyles.section}>
          {list.data.map((league) => (
            <LeagueListItem
              key={league.id}
              accountId={accountId}
              league={league}
              onPress={() => {
                setInformation(false);
                setSelected(league.id);
                setError('');
              }}
            />
          ))}
        </View>
      );
    return (
      <LeagueCard>
        <Ionicons name="people-outline" size={40} color={p['brand-ink']} />
        <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
          {getTranslation(language)('socialAdditional.youHaveNoLeaguesYet_aafc83')}
        </Text>
        <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
          {getTranslation(language)('socialAdditional.createALeagueForYourFriends_332ee0')}
        </Text>
      </LeagueCard>
    );
  }

  function renderDetailError() {
    if (!error) return null;
    return (
      <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
        {error}
      </Text>
    );
  }

  function renderLeagueDetails() {
    if (detail.isPending)
      return (
        <ActivityIndicator
          accessibilityLabel={getTranslation(language)('socialAdditional.loadingLeague_54f84c')}
        />
      );
    if (detail.isError || !detail.data)
      return (
        <>
          {button(getTranslation(language)('socialAdditional.retry_95b6f5'), () => {
            void detail.refetch();
          })}
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {getTranslation(language)('socialAdditional.couldNotLoadLeague_21541a')}
          </Text>
        </>
      );
    const league = detail.data;
    const isAdmin = league.role === 'admin';
    const canEdit = editing && isAdmin;
    return (
      <>
        {canEdit ? (
          <LeagueCard>
            <LeaguePictureEditor
              accountId={accountId}
              name={name}
              path={league.picture_url}
              draft={picture}
              onChange={setPicture}
              onBusy={setPictureBusy}
              disabled={pending}
            />
            {field(getTranslation(language)('socialAdditional.leagueName_e3b560'), name, setName)}
            {descriptionField(description ?? '')}
            {league.creator_id === accountId ? (
              <>
                <LeagueFrequencyPicker
                  value={roundFrequency}
                  onChange={setRoundFrequency}
                  disabled={pending}
                />
                <LeagueScoringSettings
                  value={scoringRules}
                  onChange={setScoringRules}
                  disabled={pending}
                />
                <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                  {getTranslation(language)('leagues.roundFrequencyEditHelp')}
                </Text>
              </>
            ) : null}
            {renderDetailError()}
            {button(
              save.isPending
                ? getTranslation(language)('socialAdditional.saving_444c23')
                : getTranslation(language)('socialAdditional.save_5bd05a'),
              () => {
                const result = nameSchema.safeParse(name);
                if (!result.success) {
                  setError(
                    language === 'es' && result.error.issues[0].message === 'Enter a league name.'
                      ? 'Introduce un nombre para la liga.'
                      : result.error.issues[0].message,
                  );
                  return;
                }
                if (selected !== null) save.mutate(selected);
              },
              pending,
              'primary',
            )}
          </LeagueCard>
        ) : (
          <LeagueInformation
            accountId={accountId}
            league={league}
            onOpenScoreHistory={setHistoryMember}
            onRoleChange={
              isAdmin
                ? async (memberId, role) => {
                    const updated = await leaguesApi.changeRole(league.id, memberId, role);
                    cache.setQueryData([...key, updated.id], updated);
                    void cache.invalidateQueries({ queryKey: [...key, updated.id] });
                  }
                : undefined
            }
            inviteAction={
              isAdmin ? (
                <LeagueIconButton
                  label={getTranslation(language)('socialAdditional.generateInvitation_3e4586')}
                  icon="link-outline"
                  disabled={pending}
                  onPress={() => generate.mutate()}
                />
              ) : undefined
            }
          >
            {renderDetailError()}
          </LeagueInformation>
        )}
      </>
    );
  }

  function renderContent() {
    if (selected !== null) return <>{renderLeagueDetails()}</>;
    if (mode === 'create')
      return (
        <LeagueCard>
          <LeaguePictureEditor
            accountId={accountId}
            name={name}
            draft={picture}
            onChange={setPicture}
            onBusy={setPictureBusy}
            disabled={pending}
          />
          {field(getTranslation(language)('socialAdditional.leagueName_e3b560'), name, setName)}
          {descriptionField(description ?? '')}
          <LeagueTimezonePicker value={timezone} onChange={setTimezone} disabled={pending} />
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {getTranslation(language)('socialAdditional.theTimezoneCannotBeChangedAfter_9dcae3')}
          </Text>
          <LeagueFrequencyPicker
            value={roundFrequency}
            onChange={setRoundFrequency}
            disabled={pending}
          />
          <LeagueScoringSettings
            value={scoringRules}
            onChange={setScoringRules}
            disabled={pending}
          />
          {error ? (
            <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
              {error}
            </Text>
          ) : null}
          {button(
            create.isPending
              ? getTranslation(language)('socialAdditional.creating_34c633')
              : getTranslation(language)('socialAdditional.createLeague_213b52'),
            () => {
              const result = createSchema.safeParse({
                name,
                timezone,
                description: description?.trim() || null,
                round_frequency: roundFrequency,
                scoring_rules: scoringRules,
              });
              if (!result.success) {
                setError(
                  language === 'es' && result.error.issues[0].message === 'Enter a league name.'
                    ? 'Introduce un nombre para la liga.'
                    : result.error.issues[0].message,
                );
                return;
              }
              create.mutate();
            },
            pending,
            'primary',
          )}
        </LeagueCard>
      );
    return (
      <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing['space-3'] }}>
          <View style={{ flexGrow: 1, flexBasis: 148 }}>
            <LeagueAction
              label={getTranslation(language)('socialAdditional.createLeague_213b52')}
              icon="add"
              variant="primary"
              onPress={() => {
                setMode('create');
                setRoundFrequency('weekly');
                setScoringRules(legacyScoringRules);
                setError('');
              }}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 148 }}>
            <LeagueAction
              label={getTranslation(language)('socialAdditional.joinALeague_e38a3c')}
              icon="link-outline"
              onPress={() => {
                setJoinOpen(true);
                setError('');
              }}
            />
          </View>
        </View>
        <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
          {getTranslation(language)('socialAdditional.yourLeagues_e4999e')}
        </Text>
        {renderLeagueList()}
      </>
    );
  }

  function renderDialogs() {
    return (
      <>
        {active && joinOpen && !token ? (
          <LeagueDialog
            title={getTranslation(language)('socialAdditional.joinALeague_e38a3c')}
            onClose={() => {
              setJoinOpen(false);
              setError('');
            }}
          >
            {field(
              getTranslation(language)('socialAdditional.invitationLinkOrToken_536aef'),
              input,
              (value) => {
                setInput(value);
                setError('');
              },
            )}
            {error ? (
              <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
                {error}
              </Text>
            ) : null}
            <LeagueAction
              label={getTranslation(language)('socialAdditional.previewInvitation_e7f45c')}
              variant="primary"
              onPress={() => {
                const value = invitationToken(input);
                if (!value) {
                  setError(
                    getTranslation(language)(
                      'socialAdditional.enterAnInvitationLinkOrToken_235509',
                    ),
                  );
                  return;
                }
                setError('');
                setJoinOpen(false);
                setToken(value);
              }}
            />
          </LeagueDialog>
        ) : null}
        {active && invite ? (
          <LeagueShareInvitation link={invite} onClose={() => setInvite('')} />
        ) : null}
        {active && token ? (
          <LeagueInvitationCard
            key={token}
            accountId={accountId}
            token={token}
            invitation={preview.data}
            loading={preview.isFetching && !preview.data}
            joining={accept.isPending}
            error={preview.isError ? message(preview.error, language) : error || undefined}
            retry={
              preview.isError &&
              (!(preview.error instanceof ApiError) || ![404, 410].includes(preview.error.status))
                ? () => {
                    void preview.refetch();
                  }
                : undefined
            }
            onJoin={() => {
              setError('');
              if (preview.data?.already_member) openInvitedLeague(preview.data.league_id);
              else accept.mutate();
            }}
            onClose={() => {
              setToken('');
              setError('');
            }}
          />
        ) : null}
      </>
    );
  }

  const header = renderHeader();
  const league = selected !== null && !detail.isError ? detail.data : undefined;
  return (
    <SafeAreaView
      edges={detailOpen ? ['top', 'bottom', 'left', 'right'] : ['top']}
      style={{ flex: 1, backgroundColor: p['surface-100'] }}
    >
      {league ? (
        <LeagueResults
          key={`results-${league.id}`}
          accountId={accountId}
          leagueId={league.id}
          active={active}
          timezone={league.timezone}
        />
      ) : null}
      {league && historyMember ? (
        <LeagueScoreHistory
          accountId={accountId}
          leagueId={league.id}
          member={historyMember}
          timezone={league.timezone ?? 'UTC'}
          active={active}
          backTo="League information"
          onBack={back}
        />
      ) : null}
      {league && !historyMember && !information ? (
        <LeagueStandings
          key={league.id}
          accountId={accountId}
          leagueId={league.id}
          active={active}
          header={header}
          onBack={back}
        />
      ) : null}
      {!(league && (historyMember || !information)) ? (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            accessibilityElementsHidden={active && Boolean(token || invite || joinOpen)}
            importantForAccessibility={
              active && (token || invite || joinOpen) ? 'no-hide-descendants' : 'auto'
            }
            contentContainerStyle={[
              screenContentStyle,
              selected !== null && { paddingTop: spacing['space-3'] },
              { paddingBottom: spacing['space-8'], gap: spacing['space-6'] },
            ]}
          >
            {header}
            {renderContent()}
          </ScrollView>
          {renderDialogs()}
        </>
      ) : null}
    </SafeAreaView>
  );
}
