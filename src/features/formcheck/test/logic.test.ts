import { createDemoAnalyzer } from '../demoAnalyzer';
import { formCheckProfiles, profileForExercise, type FormCheckProfile } from '../profiles';
import { formAnalysisSchema, type FormAnalysis } from '../schemas';
import { buildAnalysisView, listReps } from '../view';

const squat = formCheckProfiles[0];
const base = { profileId: squat.id, analyzedAt: '2026-10-25T10:00:00.000Z', durationSeconds: 20 };

test('finds a profile by exercise name ignoring case and punctuation', () => {
  expect(profileForExercise('Push-up')?.id).toBe('push-up');
  expect(profileForExercise('PUSH UP')?.id).toBe('push-up');
  expect(profileForExercise('Barbell Back Squat')?.id).toBe('back-squat');
  expect(profileForExercise('Bench press')).toBeUndefined();
});

test('lists repetitions in plain language', () => {
  expect(listReps([4])).toBe('4');
  expect(listReps([4, 5])).toBe('4 and 5');
  expect(listReps([1, 3, 4])).toBe('1, 3 and 4');
});

test('groups failed checks, orders them by reach and gives each one its own tip', () => {
  const analysis: FormAnalysis = {
    ...base,
    status: 'assessed',
    reps: [
      { index: 1, issues: [] },
      { index: 2, issues: ['hips_first'] },
      { index: 3, issues: ['depth', 'hips_first'] },
      { index: 4, issues: ['depth'] },
      { index: 5, issues: ['hips_first'] },
    ],
  };
  const view = buildAnalysisView(squat, analysis);
  if (view.kind !== 'assessed') throw new Error('expected an assessed view');
  expect(view.repCount).toBe(5);
  expect(view.issues.map((issue) => issue.id)).toEqual(['hips_first', 'depth']);
  expect(view.issues[0].title).toBe('Reps 2, 3 and 5 leaned too far forward');
  expect(view.issues[1].title).toBe('Reps 3 and 4 stopped above parallel');
  expect(view.reps.map((rep) => rep.label)).toEqual(['Good', 'Lean', 'High', 'High', 'Lean']);
  expect(view.issues.map((issue) => issue.tip)).toEqual([squat.checks[1].tip, squat.checks[0].tip]);
  // Older results have no engine stats: no priority, no finding, no times, nothing unmeasured.
  expect(view.issues[0].primary).toBe(true);
  expect(view.issues[1].primary).toBe(false);
  expect(view.issues.map((issue) => issue.finding)).toEqual([null, null]);
  expect(view.issues.map((issue) => issue.start)).toEqual([null, null]);
  expect(view.notMeasured).toEqual([]);
});

test('uses the singular title for one repetition and no issues when nothing failed', () => {
  const one = buildAnalysisView(squat, {
    ...base,
    status: 'assessed',
    reps: [{ index: 2, issues: ['depth'] }],
  });
  if (one.kind !== 'assessed') throw new Error('expected an assessed view');
  expect(one.issues[0].title).toBe('Rep 2 stopped above parallel');
  const clean = buildAnalysisView(squat, {
    ...base,
    status: 'assessed',
    reps: [{ index: 1, issues: [] }],
  });
  if (clean.kind !== 'assessed') throw new Error('expected an assessed view');
  expect(clean.issues).toEqual([]);
  // A single fault is not flagged as "fix this first": there is nothing to rank it against.
  expect(one.issues[0].primary).toBe(false);
});

test('degrades to generic text for ids no profile knows', () => {
  const view = buildAnalysisView(squat, {
    ...base,
    status: 'assessed',
    reps: [{ index: 1, issues: ['made_up'] }],
  });
  if (view.kind !== 'assessed') throw new Error('expected an assessed view');
  expect(view.issues[0].title).toBe('Form issue on rep 1');
  expect(view.reps[0].label).toBe('Check');
  const unknown = buildAnalysisView(squat, { ...base, status: 'not_assessable', reasons: ['x'] });
  if (unknown.kind !== 'not_assessable') throw new Error('expected a not-assessable view');
  expect(unknown.reasons[0].title).toBe('We could not check this recording');
});

test('lets a profile reword a reason and falls back to the generic catalogue', () => {
  const custom: FormCheckProfile = {
    ...squat,
    reasonOverrides: {
      low_light: { title: 'Custom', explanation: 'Custom text', fixes: ['Custom fix'] },
    },
  };
  const view = buildAnalysisView(custom, {
    ...base,
    status: 'not_assessable',
    reasons: ['low_light', 'too_short'],
  });
  if (view.kind !== 'not_assessable') throw new Error('expected a not-assessable view');
  expect(view.reasons.map((reason) => reason.title)).toEqual([
    'Custom',
    'The recording is too short',
  ]);
});

test('demo analyzer cycles scenarios and returns valid results', async () => {
  jest.useFakeTimers();
  const analyzer = createDemoAnalyzer(['issues', 'clean', 'not_assessable', 'failure']);
  const recording = { uri: null, durationSeconds: 20 };
  const run = async () => {
    const pending = analyzer.analyze({ profile: squat, recording });
    const settled = pending.then(
      (value) => value,
      (error: unknown) => error,
    );
    await jest.advanceTimersByTimeAsync(1500);
    return settled;
  };
  const issues = (await run()) as FormAnalysis;
  expect(formAnalysisSchema.parse(issues)).toBeTruthy();
  expect(issues.status === 'assessed' && issues.reps.filter((r) => r.issues.length)).toHaveLength(
    2,
  );
  const clean = (await run()) as FormAnalysis;
  expect(clean.status === 'assessed' && clean.reps.every((rep) => !rep.issues.length)).toBe(true);
  expect(((await run()) as FormAnalysis).status).toBe('not_assessable');
  expect(await run()).toBeInstanceOf(Error);
  expect(analyzer.isDemo).toBe(true);
  jest.useRealTimers();
});

test('praises what passed on every rep and calls a clean high-scoring set great', () => {
  const analysis: FormAnalysis = {
    ...base,
    status: 'assessed',
    score: 96,
    strengths: ['depth', 'lockout', 'tempo', 'heels'],
    reps: [
      { index: 1, issues: [] },
      { index: 2, issues: [] },
    ],
  };
  const view = buildAnalysisView(squat, analysis);
  if (view.kind !== 'assessed') throw new Error('expected an assessed view');
  expect(view.verdict).toBe('Great set');
  expect(view.score).toBe(96);
  expect(view.praise).toEqual([
    'You hit parallel on every rep.',
    'You stood all the way up on every rep.',
    'You lowered with control on every rep.',
  ]);
  const solid = buildAnalysisView(squat, { ...analysis, score: 80, strengths: undefined });
  if (solid.kind !== 'assessed') throw new Error('expected an assessed view');
  expect(solid.verdict).toBe('Solid set');
  expect(solid.praise).toEqual([]);
});

test('builds Spanish analysis copy from stable criterion IDs', () => {
  const profile = profileForExercise('Back squat')!;
  const result = buildAnalysisView(
    profile,
    {
      profileId: profile.id,
      analyzedAt: '2026-10-25T10:00:00.000Z',
      durationSeconds: 5,
      status: 'assessed',
      reps: [{ index: 1, issues: ['depth'] }],
    },
    'es',
  );
  expect(result.kind).toBe('assessed');
  if (result.kind === 'assessed') {
    expect(result.issues[0].title).toContain('Repetición 1');
    expect(result.issues[0].tip).toContain('banco');
  }
});

describe('detailed feedback', () => {
  const stats = {
    depth: { measured: 5, priority: 0.12, value: 4.2, distance: 4.2 },
    hips_first: { measured: 5, priority: 0.3, value: 20, distance: 6 },
  };
  const detailed: FormAnalysis = {
    ...base,
    status: 'assessed',
    reps: [
      { index: 1, issues: [], start: 0.4, end: 2.1 },
      { index: 2, issues: ['depth'], start: 2.1, end: 4 },
      { index: 3, issues: ['depth', 'hips_first'], start: 4, end: 6.2 },
      { index: 4, issues: ['depth', 'hips_first'], start: 6.2, end: 8 },
    ],
    checks: stats,
    mainFault: 'hips_first',
  };

  function assessed(analysis: FormAnalysis, language: 'en' | 'es' = 'en') {
    const view = buildAnalysisView(squat, analysis, language);
    if (view.kind !== 'assessed') throw new Error('expected an assessed view');
    return view;
  }

  test('puts the engine main fault first even when another fault reaches more reps', () => {
    const view = assessed(detailed);
    expect(view.issues.map((issue) => [issue.id, issue.primary])).toEqual([
      ['hips_first', true],
      ['depth', false],
    ]);
  });

  test('without a main fault, ranks faults by the points they cost', () => {
    const view = assessed({ ...detailed, mainFault: null });
    expect(view.issues.map((issue) => issue.id)).toEqual(['hips_first', 'depth']);
    expect(view.issues.some((issue) => issue.primary)).toBe(false);
  });

  test('explains what was measured on the faulty reps with the engine wording', () => {
    const view = assessed(detailed);
    const depth = view.issues.find((issue) => issue.id === 'depth')!;
    expect(depth.finding).toBe('In 3 of 5 reps your hips stayed ~4 cm above your knees.');
    expect(depth.tip).toBe(squat.checks.find((c) => c.id === 'depth')!.tip);
    const es = assessed(detailed, 'es').issues.find((issue) => issue.id === 'depth')!;
    expect(es.finding).toBe(
      'En 3 de 5 repeticiones la cadera se quedó ~4 cm por encima de la rodilla.',
    );
    expect(es.tip).toContain('banco');
  });

  test('links reps and faults to their moment in the recording', () => {
    const view = assessed(detailed);
    expect(view.reps.map((rep) => rep.start)).toEqual([0.4, 2.1, 4, 6.2]);
    // A fault opens the replay at its first affected rep.
    expect(view.issues.map((issue) => [issue.id, issue.start])).toEqual([
      ['hips_first', 4],
      ['depth', 2.1],
    ]);
  });

  test('tells unmeasured checks apart from passed ones and never praises them', () => {
    const analysis: FormAnalysis = {
      ...detailed,
      reps: detailed.reps.map((rep) => ({ ...rep, issues: [] })),
      checks: {
        ...stats,
        hips_first: { measured: 4, priority: 0, value: null, distance: null },
        depth: { measured: 0, priority: 0, value: null, distance: null },
      },
      mainFault: null,
      strengths: ['hips_first'],
    };
    const view = assessed(analysis);
    expect(view.notMeasured).toEqual([
      {
        id: 'depth',
        label: 'Depth',
        text: 'Depth was not checked: the camera could not see your hip and knee clearly.',
      },
    ]);
    expect(view.praise).toHaveLength(1);
    expect(view.praise[0]).not.toMatch(/parallel/);
    expect(assessed(analysis, 'es').notMeasured[0].text).toBe(
      'No se ha podido comprobar la profundidad: la cámara no vio bien la cadera y la rodilla.',
    );
  });

  test('still parses results stored before the detailed fields existed', () => {
    const old = { ...base, status: 'assessed', reps: [{ index: 1, issues: ['depth'] }] };
    expect(formAnalysisSchema.parse(old)).toEqual(old);
    expect(formAnalysisSchema.parse(detailed)).toEqual(detailed);
  });
});
