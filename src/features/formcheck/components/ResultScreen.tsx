import type { Language } from '@/i18n/Language';
import { getTranslation } from '@/i18n/catalog';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useLanguage } from '@/i18n/Language';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
import { Button, ui } from '@/features/training/components/ui';
import type { AnalysisView } from '../view';
import { FormCheckScreen } from './FormCheckScreen';

type Assessed = Extract<AnalysisView, { kind: 'assessed' }>;
type Issue = Assessed['issues'][number];
/** Opens the recording, from `seconds` when given. */
type WatchFrom = (seconds?: number) => void;

function repSummary(repCount: number, language: Language) {
  if (language === 'es') return repCount === 1 ? 'repetición detectada' : 'repeticiones detectadas';
  return repCount === 1 ? 'rep detected' : 'reps detected';
}

function repAccessibilityLabel(index: number, ok: boolean, label: string, language: Language) {
  if (language === 'es') return `Repetición ${index}: ${ok ? 'sin problemas' : label}`;
  return `Rep ${index}: ${ok ? 'no issues' : label}`;
}

function RepResults({
  view,
  language,
  p,
  onWatchFrom,
}: Readonly<{
  view: Assessed;
  language: Language;
  p: ReturnType<typeof usePalette>;
  /** Present when the recording can be played: each rep with a known start opens it there. */
  onWatchFrom?: WatchFrom;
}>) {
  const t = getTranslation(language);
  return (
    <View style={ui.gap}>
      <Text style={[textStyles.overline, { color: p['ink-muted'] }]}>
        {getTranslation(language)('formcheck.ResultScreen.rEPBYREP')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing['space-2'] }}>
        {view.reps.map((rep) => {
          const start = rep.start;
          const label = repAccessibilityLabel(rep.index, rep.ok, rep.label, language);
          const chip = {
            minWidth: 52,
            alignItems: 'center',
            gap: spacing['space-1'],
            paddingVertical: spacing['space-2'],
            paddingHorizontal: spacing['space-2'],
            borderRadius: radii['radius-md'],
            backgroundColor: p['surface-200'],
          } as const;
          const body = (
            <>
              <Text style={[textStyles.label, { color: p.ink, fontVariant: ['tabular-nums'] }]}>
                {rep.index}
              </Text>
              <Text style={[textStyles.label, { color: rep.ok ? p.success : p.warning }]}>
                {rep.label}
              </Text>
            </>
          );
          if (!onWatchFrom || start === null)
            return (
              <View key={rep.index} accessibilityLabel={label} style={chip}>
                {body}
              </View>
            );
          return (
            <Pressable
              key={rep.index}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityHint={t('formcheck.ResultScreen.watchRepHint')}
              onPress={() => onWatchFrom(start)}
              style={({ pressed }) => [chip, { opacity: pressed ? 0.55 : 1 }]}
            >
              {body}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Placeholder results must never read as a real assessment. */
export function DemoNotice() {
  const p = usePalette();
  const language = useLanguage();
  return (
    <View
      accessibilityRole="alert"
      style={[ui.row, ui.card, { backgroundColor: p['surface-300'], alignItems: 'flex-start' }]}
    >
      <Feather name="info" size={18} color={p.info} style={{ marginTop: 2 }} />
      <Text style={[textStyles['body-sm'], { color: p.ink, flex: 1 }]}>
        {getTranslation(language)(
          'formcheck.ResultScreen.demoAnalysisThisResultIsAPlaceholderNotARealCheckOfYourFormYet',
        )}
      </Text>
    </View>
  );
}

/** Things the user did well, each with a check mark. */
function PraiseList({ items }: Readonly<{ items: string[] }>) {
  const p = usePalette();
  return (
    <View style={{ gap: spacing['space-2'] }}>
      {items.map((item) => (
        <View key={item} style={[ui.row, { alignItems: 'flex-start' }]}>
          <Feather name="check" size={16} color={p.success} style={{ marginTop: 2 }} />
          <Text style={[textStyles['body-sm'], { color: p.ink, flex: 1 }]}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** One fault: what happened, on which reps, what was measured and how to fix it. */
function IssueCard({
  issue,
  language,
  onWatchFrom,
}: Readonly<{ issue: Issue; language: Language; onWatchFrom?: WatchFrom }>) {
  const p = usePalette();
  const t = getTranslation(language);
  const start = issue.start;
  return (
    <View
      style={[
        ui.card,
        { backgroundColor: p['surface-200'] },
        issue.primary ? { borderWidth: 1, borderColor: p.warning } : null,
      ]}
    >
      <Text style={[textStyles.overline, { color: p.warning }]}>
        {issue.primary ? `${t('formcheck.ResultScreen.fixFirst')} · ` : ''}
        {t('formcheck.ResultScreen.iSSUE')} · {issue.label.toUpperCase()}
      </Text>
      <Text style={[textStyles['title-md'], { color: p.ink }]}>{issue.title}</Text>
      {issue.explanation ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{issue.explanation}</Text>
      ) : null}
      {issue.finding ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{issue.finding}</Text>
      ) : null}
      {issue.tip ? (
        <View style={[ui.row, { alignItems: 'flex-start' }]}>
          <Feather
            name="arrow-right-circle"
            size={16}
            color={p['brand-ink']}
            style={{ marginTop: 2 }}
          />
          <Text style={[textStyles['body-sm'], { color: p.ink, flex: 1 }]}>
            <Text style={{ fontWeight: '600' }}>{t('formcheck.ResultScreen.howToFix')}: </Text>
            {issue.tip}
          </Text>
        </View>
      ) : null}
      {onWatchFrom && start !== null ? (
        <Button
          title={t('formcheck.ResultScreen.watchRep', { rep: issue.reps[0] })}
          icon="play"
          secondary
          onPress={() => onWatchFrom(start)}
        />
      ) : null}
    </View>
  );
}

/** Checks the camera could not measure: said plainly, never counted as passed or failed. */
function NotMeasuredCard({
  items,
  language,
}: Readonly<{ items: Assessed['notMeasured']; language: Language }>) {
  const p = usePalette();
  return (
    <View style={[ui.card, { backgroundColor: p['surface-200'] }]}>
      <Text style={[textStyles.overline, { color: p['ink-muted'] }]}>
        {getTranslation(language)('formcheck.ResultScreen.nOTMEASURED')}
      </Text>
      {items.map((item) => (
        <View key={item.id} style={[ui.row, { alignItems: 'flex-start' }]}>
          <Feather name="eye-off" size={16} color={p['ink-muted']} style={{ marginTop: 2 }} />
          <Text style={[textStyles['body-sm'], { color: p.ink, flex: 1 }]}>{item.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** Reps, findings and advice for an assessed set. Nothing here is specific to one exercise. */
export function ResultScreen({
  view,
  exerciseName,
  setNumber,
  isDemo,
  hasVideo,
  quotaBanner,
  customFooter,
  onWatchVideo,
  onRecordAgain,
  onDone,
}: Readonly<{
  view: Assessed;
  exerciseName: string;
  setNumber: number;
  isDemo: boolean;
  hasVideo: boolean;
  quotaBanner?: React.ReactNode;
  customFooter?: React.ReactNode;
  /** Opens the recording; with `seconds`, from that moment (a rep or fault). */
  onWatchVideo: WatchFrom;
  onRecordAgain: () => void;
  onDone: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const watchFrom = hasVideo ? onWatchVideo : undefined;
  return (
    <FormCheckScreen
      overline={`${exerciseName.toUpperCase()} · ${getTranslation(language)('formcheck.ResultScreen.sET')} ${setNumber}`}
      title={getTranslation(language)('formcheck.ResultScreen.setAnalyzed')}
      backLabel={getTranslation(language)('formcheck.ResultScreen.backToWorkout')}
      onBack={onDone}
      footer={
        customFooter ?? (
          <>
            {quotaBanner}
            <Button
              title={getTranslation(language)('formcheck.ResultScreen.done')}
              onPress={onDone}
            />
            {hasVideo ? (
              <Button
                title={getTranslation(language)('formcheck.ResultScreen.watchRecording')}
                icon="play"
                onPress={() => onWatchVideo()}
                secondary
              />
            ) : null}
            <Button
              title={getTranslation(language)('formcheck.ResultScreen.recordAgain')}
              icon="video"
              onPress={onRecordAgain}
              secondary
            />
          </>
        )
      }
    >
      {isDemo ? <DemoNotice /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing['space-2'] }}>
        <Text style={[textStyles['metric-xl'], { color: p.ink, fontVariant: ['tabular-nums'] }]}>
          {view.repCount}
        </Text>
        <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
          {repSummary(view.repCount, language)}
        </Text>
      </View>
      {view.score !== null ? (
        <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
          {getTranslation(language)('formcheck.ResultScreen.techniqueScore')}{' '}
          <Text style={{ color: p.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
            {Math.round(view.score)}
          </Text>{' '}
          / 100
        </Text>
      ) : null}
      <RepResults view={view} language={language} p={p} onWatchFrom={watchFrom} />
      {view.issues.length ? (
        <>
          {view.praise.length ? (
            <View style={[ui.card, { backgroundColor: p['surface-200'] }]}>
              <Text style={[textStyles.overline, { color: p.success }]}>
                {getTranslation(language)('formcheck.ResultScreen.wHATWENTWELL')}
              </Text>
              <PraiseList items={view.praise} />
            </View>
          ) : null}
          {view.issues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} language={language} onWatchFrom={watchFrom} />
          ))}
        </>
      ) : (
        <View style={[ui.card, { backgroundColor: p['surface-200'] }]}>
          <View style={ui.row}>
            <Feather name="check-circle" size={20} color={p.success} />
            <Text style={[textStyles['title-md'], { color: p.ink }]}>{view.verdict}</Text>
          </View>
          {view.praise.length ? (
            <PraiseList items={view.praise} />
          ) : (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {getTranslation(language)('formcheck.ResultScreen.everyRepLookedGoodKeepItUp')}
            </Text>
          )}
        </View>
      )}
      {view.notMeasured.length ? (
        <NotMeasuredCard items={view.notMeasured} language={language} />
      ) : null}
      <Text style={[textStyles.caption, { color: p['ink-muted'] }]}>
        {getTranslation(language)('formcheck.ResultScreen.wrongCountYouCanEditTheRepsInTheSet')}
      </Text>
    </FormCheckScreen>
  );
}
