import { bundledSpecs } from '../engine';
import { analyze } from '../engine/analyze';
import { FAULT_BELOW } from '../engine/scoring';
import { parseSpec } from '../engine/spec';
import { load, toSeries } from '../engine/test/loadFixtures';
import { toFormAnalysis } from '../engineAnalysis';
import {
  formCheckExerciseNames,
  formCheckProfiles,
  profileById,
  profileForExercise,
} from '../profiles';
import { genericReasons } from '../reasons';
import { formAnalysisSchema } from '../schemas';
import { buildAnalysisView } from '../view';

const recording = { uri: 'file:///set.mp4', durationSeconds: 30 };

function analyzeFixture(name: string) {
  const fx = load(name);
  return analyze(toSeries(fx.series), parseSpec(fx.spec), 'en');
}

describe('profiles and engine specs', () => {
  it.each(formCheckProfiles.map((p) => [p.id, p] as const))(
    '%s has wording for every criterion its spec scores',
    (_, profile) => {
      const spec = bundledSpecs[profile.specId];
      const enabled = spec.criteria.filter((c) => !c.disabled).map((c) => c.id);
      expect(profile.checks.map((c) => c.id).sort()).toEqual([...enabled].sort());
    },
  );

  it.each(formCheckProfiles.map((p) => [p.id, p] as const))(
    '%s has praise for every criterion its spec scores',
    (_, profile) => {
      const spec = bundledSpecs[profile.specId];
      for (const c of spec.criteria.filter((c) => !c.disabled)) {
        const check = profile.checks.find((k) => k.id === c.id);
        expect(check?.praise ?? spec.cues[c.id]?.good.en).toBeTruthy();
      }
    },
  );

  it('finds a profile for the catalogue names of the supported exercises', () => {
    expect(profileForExercise('Squat')?.id).toBe('back-squat');
    expect(profileForExercise('Push-up')?.id).toBe('push-up');
    expect(profileForExercise('Hammer Curl')?.id).toBe('hammer-curl');
    expect(profileForExercise('Seated Shoulder Press')?.id).toBe('seated-shoulder-press');
    expect(profileForExercise('Dumbbell One Arm Bent-over Row')?.id).toBe('dumbbell-row');
    expect(profileForExercise('Triceps Dip')?.id).toBe('triceps-dip');
    expect(profileForExercise('Dip on Floor with Chair')?.id).toBe('triceps-dip');
    expect(profileForExercise('Front Raise')?.id).toBe('front-raise');
    expect(profileForExercise('Lateral Raise')?.id).toBe('lateral-raise');
    expect(profileForExercise('Hip Thrusts')?.id).toBe('hip-thrust');
    expect(profileForExercise('Crunch Floor')?.id).toBe('crunch');
  });

  it.each([
    ['Diamond Push up ', 'diamond-push-up', 'diamond_push_up'],
    ['Diamond Push-up', 'diamond-push-up', 'diamond_push_up'],
    ['Close-grip Push-up', 'close-grip-push-up', 'close_grip_push_up'],
    ['Wide Hand Push up', 'wide-push-up', 'wide_push_up'],
    ['Incline Push-up', 'incline-push-up', 'incline_push_up'],
    ['Elevanted Push-Up', 'incline-push-up', 'incline_push_up'],
    ['Decline Push-Up', 'decline-push-up', 'decline_push_up'],
    ['Goblet Squat', 'goblet-squat', 'goblet_squat'],
    ['Sumo Squat', 'sumo-squat', 'sumo_squat'],
    ['Cross Body Hammer Curl', 'cross-body-hammer-curl', 'cross_body_hammer_curl'],
    ['Arnold Press', 'arnold-press', 'arnold_press'],
  ])('matches the catalogue variant "%s"', (name, id, specId) => {
    const profile = profileForExercise(name);
    expect(profile).toMatchObject({ id, specId });
    expect(bundledSpecs[profile!.specId].base?.id).toBe(
      profileById(profile!.baseProfileId!)?.specId,
    );
  });

  it('gives each exercise name to one profile only', () => {
    const normalize = (n: string) =>
      n
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const names = formCheckProfiles.flatMap((p) => [...new Set(p.exerciseNames.map(normalize))]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});

describe('toFormAnalysis', () => {
  it('turns an assessed set into reps with the criteria they failed', () => {
    const result = analyzeFixture('synthetic-hammer_curl');
    const analysis = toFormAnalysis(result, profileById('hammer-curl')!, recording, new Date(0));
    expect(formAnalysisSchema.parse(analysis)).toEqual(analysis);
    if (analysis.status !== 'assessed' || !result.assessable) throw new Error('expected assessed');
    expect(analysis.reps).toHaveLength(8);
    expect(analysis.score).toBe(result.feedback.score);
    expect(analysis.source).toEqual({ engine: '0.2.0', spec: 'hammer_curl', specVersion: 2 });
    expect(analysis.reps[2].issues).toContain('top'); // the half rep of the synthetic plan
    expect(analysis.reps[0].issues).toEqual([]);
  });

  it('never reports disabled criteria', () => {
    const result = analyzeFixture('synthetic-hammer_curl-calibrated-es');
    const analysis = toFormAnalysis(result, profileById('hammer-curl')!, recording);
    if (analysis.status !== 'assessed') throw new Error('expected assessed');
    expect(analysis.reps.flatMap((r) => r.issues)).not.toContain('drift');
  });

  it.each([
    ['unassessable-not_side_view', 'hammer-curl', 'wrong_angle'],
    ['unassessable-missing_joints', 'dumbbell-row', 'body_not_visible'],
    ['unassessable-too_short', 'push-up', 'too_short'],
    ['unassessable-no_reps', 'hammer-curl', 'no_reps_detected'],
    ['real-squat-bad-subject_002', 'back-squat', 'body_not_visible'],
  ])('maps %s to a reason the app can explain', (fixture, profileId, reason) => {
    const analysis = toFormAnalysis(analyzeFixture(fixture), profileById(profileId)!, recording);
    expect(analysis).toMatchObject({ status: 'not_assessable', reasons: [reason] });
    expect(genericReasons[reason]).toBeDefined();
  });

  it('says the hips are hidden when they are what is missing', () => {
    const result = {
      exercise: 'back_squat',
      assessable: false as const,
      reason: 'missing_joints' as const,
      error: '',
      detail: { joints: ['knee' as const, 'hip' as const] },
      warnings: [],
    };
    expect(toFormAnalysis(result, profileById('back-squat')!, recording)).toMatchObject({
      reasons: ['hips_not_visible'],
    });
  });

  it('explains low confidence', () => {
    const result = {
      exercise: 'push_up',
      assessable: false as const,
      reason: 'low_confidence' as const,
      error: '',
      detail: { reps: 3 },
      warnings: [],
    };
    expect(toFormAnalysis(result, profileById('push-up')!, recording)).toMatchObject({
      reasons: ['low_confidence'],
    });
    expect(genericReasons.low_confidence.fixes.length).toBeGreaterThan(0);
  });

  it('asks to film a front-view exercise from the front', () => {
    const result = analyzeFixture('unassessable-not_front_view');
    expect(result).toMatchObject({ assessable: false, reason: 'not_front_view' });
    expect(toFormAnalysis(result, profileById('lateral-raise')!, recording)).toMatchObject({
      reasons: ['wrong_angle_front'],
    });
    expect(genericReasons.wrong_angle_front.fixes[0]).toMatch(/in front of you/);
  });
});

describe('detailed feedback matches the engine', () => {
  const assessedFixtures = [
    ['synthetic-back_squat', 'back-squat'],
    ['synthetic-push_up', 'push-up'],
    ['synthetic-hammer_curl', 'hammer-curl'],
    ['synthetic-hammer_curl-calibrated-es', 'hammer-curl'],
    ['synthetic-seated_shoulder_press', 'seated-shoulder-press'],
    ['synthetic-dumbbell_row', 'dumbbell-row'],
    ['synthetic-triceps_dip', 'triceps-dip'],
    ['synthetic-front_raise', 'front-raise'],
    ['synthetic-lateral_raise', 'lateral-raise'],
    ['synthetic-hip_thrust', 'hip-thrust'],
    ['synthetic-crunch', 'crunch'],
    ['real-push_up-bad-subject_018', 'push-up'],
    ['real-squat-good-subject_010', 'back-squat'],
  ] as const;

  it.each(assessedFixtures)('%s keeps rep times, stats and the main fault', (name, profileId) => {
    const result = analyzeFixture(name);
    const analysis = toFormAnalysis(result, profileById(profileId)!, recording, new Date(0));
    if (analysis.status !== 'assessed' || !result.assessable) throw new Error('expected assessed');
    expect(formAnalysisSchema.parse(analysis)).toEqual(analysis);
    expect(analysis.reps.map((r) => [r.start, r.end])).toEqual(
      result.reps.map((r) => [r.start_s, r.end_s]),
    );
    expect(analysis.mainFault).toBe(result.feedback.main_fault);
    const disabled = Object.entries(result.reps[0].criteria)
      .filter(([, c]) => c.disabled)
      .map(([id]) => id);
    for (const id of disabled) expect(analysis.checks).not.toHaveProperty(id);
    for (const [id, s] of Object.entries(analysis.checks ?? {}))
      expect(s.measured).toBe(result.stats[id].evaluated);
  });

  it.each(assessedFixtures)('%s shows the engine finding for its main fault', (name, profileId) => {
    const profile = profileById(profileId)!;
    const result = analyzeFixture(name);
    if (!result.assessable) throw new Error('expected assessed');
    const view = buildAnalysisView(profile, toFormAnalysis(result, profile, recording));
    if (view.kind !== 'assessed') throw new Error('expected an assessed view');
    const main = result.feedback.main_fault;
    const primary = view.issues.find((issue) => issue.id === main);
    if (main === null) expect(view.issues.every((issue) => !issue.primary)).toBe(true);
    else {
      expect(view.issues[0].id).toBe(main);
      expect(primary?.finding).toBe(result.feedback.finding);
      expect(primary?.tip).toBeTruthy();
    }
    // Every reported fault comes with a correction, and every rep it names really failed it.
    for (const issue of view.issues) {
      expect(issue.tip).toBeTruthy();
      for (const rep of issue.reps)
        expect(result.reps[rep - 1].criteria[issue.id].sub).toBeLessThan(FAULT_BELOW);
    }
  });
});

describe('strengths', () => {
  it('are the measured criteria that no rep failed', () => {
    const result = analyzeFixture('synthetic-push_up');
    const analysis = toFormAnalysis(result, profileById('push-up')!, recording, new Date(0));
    if (analysis.status !== 'assessed' || !result.assessable) throw new Error('expected assessed');
    const failedSomewhere = new Set(analysis.reps.flatMap((rep) => rep.issues));
    expect(analysis.strengths?.length).toBeGreaterThan(0);
    for (const id of analysis.strengths ?? []) {
      expect(failedSomewhere.has(id)).toBe(false);
      expect(result.reps.some((rep) => rep.criteria[id].sub !== null)).toBe(true);
    }
  });
});

test('lists every supported name once, normalized for the API exact_name filter', () => {
  const names = formCheckExerciseNames();
  // The API accepts up to 100 exact_name values.
  expect(names.length).toBeLessThanOrEqual(100);
  expect(new Set(names).size).toBe(names.length);
  for (const name of names) expect(name).toMatch(/^[a-z0-9]+( [a-z0-9]+)*$/);
  expect(names).toEqual(
    expect.arrayContaining(['push up', 'squat', 'hip thrusts', 'crunch floor']),
  );
  for (const profile of formCheckProfiles) {
    for (const name of profile.exerciseNames) expect(profileForExercise(name)).toBeDefined();
  }
});
