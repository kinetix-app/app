import { getTranslation } from '@/i18n/catalog';
import { type Language } from '@/i18n/Language';
import { bundledSpecs } from './engine';
import type { ExerciseSpec } from './engine';
import { fill, fmt } from './engine/feedback';
import type { Joint } from './engine/spec';
import type { FormCheckProfile } from './profiles';
import {
  genericReasons,
  unknownReason,
  spanishReasons,
  spanishUnknownReason,
  type NotAssessableReason,
} from './reasons';
import type { FormAnalysis } from './schemas';

/** `start` is where the rep begins in the recording, in seconds, when it is known. */
export type RepView = { index: number; ok: boolean; label: string; start: number | null };
export type IssueView = {
  id: string;
  label: string;
  title: string;
  explanation: string;
  /** What was measured on the faulty reps, e.g. "In 3 of 8 reps your hips stayed ~5 cm…". */
  finding: string | null;
  /** How to correct it in the next set. */
  tip: string | null;
  reps: number[];
  /** The correction to make first, when the set has more than one fault. */
  primary: boolean;
  /** Start of the first affected rep in the recording, in seconds, when it is known. */
  start: number | null;
};
/** A check that could not be measured on any rep: neither passed nor failed. */
export type NotMeasuredView = { id: string; label: string; text: string };
export type AnalysisView =
  | {
      kind: 'assessed';
      repCount: number;
      reps: RepView[];
      /** Faults, the one costing most first. */
      issues: IssueView[];
      /** Checks the camera could not measure, so they are neither praised nor reported. */
      notMeasured: NotMeasuredView[];
      /** 0–100 technique score, when the engine produced one. */
      score: number | null;
      /** What went well: checks passed on every rep (at most three). */
      praise: string[];
      /** Headline when no rep had an issue. */
      verdict: string;
    }
  | { kind: 'not_assessable'; reasons: (NotAssessableReason & { id: string })[] };

const MAX_PRAISE = 3;
const GREAT_SCORE = 90;

function reasonText(profile: FormCheckProfile, id: string, language: Language) {
  if (language === 'es') return spanishReasons[id] ?? spanishUnknownReason;
  return profile.reasonOverrides?.[id] ?? genericReasons[id] ?? unknownReason;
}

function repLabel(
  id: string,
  cues: ExerciseSpec['cues'],
  checks: Map<string, FormCheckProfile['checks'][number]>,
  language: Language,
) {
  if (language === 'es') return cues?.[id]?.live.es ?? 'Revisar';
  return checks.get(id)?.repLabel ?? 'Check';
}

function repStatusLabel(ok: boolean, language: Language) {
  if (ok) return getTranslation(language)('formcheck.view.good');
  return getTranslation(language)('formcheck.view.check');
}

function issueTitle(
  id: string,
  reps: number[],
  cues: ExerciseSpec['cues'],
  checks: Map<string, FormCheckProfile['checks'][number]>,
  language: Language,
) {
  if (language === 'es') {
    const plural = reps.length === 1 ? 'Repetición' : 'Repeticiones';
    return `${plural} {reps}: ${cues[id]?.live.es ?? 'revisa la técnica'}`;
  }
  return checks.get(id)?.title[reps.length === 1 ? 'one' : 'other'] ?? 'Form issue on rep {reps}';
}

function issueLabel(
  id: string,
  cues: ExerciseSpec['cues'],
  checks: Map<string, FormCheckProfile['checks'][number]>,
  language: Language,
) {
  if (language === 'es') return cues[id]?.label.es ?? 'Técnica';
  return checks.get(id)?.label ?? 'Form';
}

function praiseFor(
  id: string,
  cues: ExerciseSpec['cues'],
  checks: Map<string, FormCheckProfile['checks'][number]>,
  language: Language,
) {
  if (language === 'es') return cues[id]?.good.es;
  return checks.get(id)?.praise ?? cues[id]?.good.en;
}

function issueTip(
  id: string,
  cues: ExerciseSpec['cues'],
  checks: Map<string, FormCheckProfile['checks'][number]>,
  language: Language,
) {
  if (language === 'es') return cues[id]?.fix.es ?? null;
  return checks.get(id)?.tip ?? cues[id]?.fix.en ?? null;
}

type CheckStats = NonNullable<Extract<FormAnalysis, { status: 'assessed' }>['checks']>;

/** The engine's quantified finding for a check, with the same numbers and rounding it uses. */
function findingText(
  id: string,
  faulty: number,
  stats: CheckStats | undefined,
  spec: ExerciseSpec | undefined,
  language: Language,
) {
  const s = stats?.[id];
  const criterion = spec?.criteria.find((c) => c.id === id);
  const template = spec?.cues[id]?.finding[language];
  if (!s || !criterion || !template || s.distance === null || s.value === null) return null;
  const decimals = criterion.unit === 's' ? 1 : 0;
  const mag = criterion.unit === 'scale' ? Math.max(s.distance, 1) : s.distance;
  return fill(template, {
    n: faulty,
    total: s.measured,
    mag: fmt(mag, decimals, language),
    value: fmt(s.value, decimals, language),
  });
}

/** "shoulder, elbow and wrist" / "el hombro, el codo y la muñeca". */
function listJoints(joints: readonly Joint[], language: Language) {
  const t = getTranslation(language);
  const names = [...new Set(joints)].map((joint) => t(`formcheck.joints.${joint}`));
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${t('formcheck.view.and')} ${names.at(-1)}`;
}

function verdict(score: number | null, language: Language) {
  if (score !== null && score >= GREAT_SCORE)
    return getTranslation(language)('formcheck.view.greatSet');
  return getTranslation(language)('formcheck.view.solidSet');
}

/** "4", "4 and 5", "1, 3 and 4". */
export function listReps(reps: number[], language: Language = 'en'): string {
  if (reps.length <= 1) return reps.join('');
  return `${reps.slice(0, -1).join(', ')} ${getTranslation(language)('formcheck.view.and')} ${reps.at(-1)}`;
}

/** Turns stored ids into display text. Unknown ids degrade to generic text instead of failing. */
export function buildAnalysisView(
  profile: FormCheckProfile,
  analysis: FormAnalysis,
  language: Language = 'en',
): AnalysisView {
  if (analysis.status === 'not_assessable') {
    return {
      kind: 'not_assessable',
      reasons: analysis.reasons.map((id) => ({
        id,
        ...reasonText(profile, id, language),
      })),
    };
  }
  const spec = bundledSpecs[profile.specId] as ExerciseSpec | undefined;
  const cues = spec?.cues ?? {};
  const checks = new Map(profile.checks.map((check) => [check.id, check]));
  const stats = analysis.checks;
  const starts = new Map(analysis.reps.map((rep) => [rep.index, rep.start ?? null]));
  const affected = new Map<string, number[]>();
  for (const rep of analysis.reps)
    for (const id of rep.issues) affected.set(id, [...(affected.get(id) ?? []), rep.index]);
  const main = analysis.mainFault;
  const rank = (id: string) => (id === main ? Infinity : (stats?.[id]?.priority ?? -1));
  const issues = [...affected.entries()]
    // The engine's main fault first, then what costs the most points, then what affects most reps.
    .sort(([a, aReps], [b, bReps]) => rank(b) - rank(a) || bReps.length - aReps.length)
    .map(([id, reps], i, all) => ({
      id,
      label: issueLabel(id, cues, checks, language),
      title: issueTitle(id, reps, cues, checks, language).replace(
        '{reps}',
        listReps(reps, language),
      ),
      explanation: language === 'es' ? '' : (checks.get(id)?.explanation ?? ''),
      finding: findingText(id, reps.length, stats, spec, language),
      tip: issueTip(id, cues, checks, language),
      reps,
      // Older results have no main fault: the first of several issues is the one to fix first.
      primary: all.length > 1 && (main === undefined ? i === 0 : id === main),
      start: starts.get(reps[0]) ?? null,
    }));
  const notMeasured = Object.entries(stats ?? {})
    .filter(([id, s]) => s.measured === 0 && !affected.has(id))
    .map(([id]) => ({
      id,
      label: issueLabel(id, cues, checks, language),
      text: getTranslation(language)('formcheck.view.notMeasured', {
        check: issueLabel(id, cues, checks, language),
        joints: listJoints(spec?.criteria.find((c) => c.id === id)?.points ?? [], language),
      }),
    }));
  const praise = (analysis.strengths ?? [])
    .map((id) => praiseFor(id, cues, checks, language))
    .filter((text): text is string => Boolean(text))
    .slice(0, MAX_PRAISE);
  const score = analysis.score ?? null;
  return {
    kind: 'assessed',
    repCount: analysis.reps.length,
    reps: analysis.reps.map((rep) => ({
      index: rep.index,
      ok: rep.issues.length === 0,
      label:
        rep.issues.length === 0
          ? repStatusLabel(true, language)
          : repLabel(rep.issues[0], cues, checks, language),
      start: rep.start ?? null,
    })),
    issues,
    notMeasured,
    score,
    praise,
    verdict: verdict(score, language),
  };
}
