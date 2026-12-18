/** Spec inheritance: same merge rules as the Python reference (model/kinetix_technique.py). */
import { analyze } from '../analyze';
import { resolveSpec, type ExerciseSpec } from '../spec';
import { bundledSpecs } from '../specs';
import { load, toSeries } from './loadFixtures';

const bases: Record<string, ExerciseSpec> = bundledSpecs;
const pushUp = bundledSpecs.push_up;
const narrow = {
  id: 'narrow_push_up',
  extends: 'push_up',
  version: 1,
  catalog: 'diamond-push-up',
  name: { es: 'Flexiones estrechas', en: 'Narrow push-ups' },
  override: {
    criteria: [
      { id: 'depth', ideal_max: 100 },
      { id: 'pike', disabled: true },
    ],
    cues: { depth: { fix: { es: 'Baja más.', en: 'Go lower.' } } },
  },
};

const criterion = (spec: ExerciseSpec, id: string) => spec.criteria.find((c) => c.id === id);

describe('resolveSpec', () => {
  const spec = resolveSpec(narrow, bases);

  it('patches a criterion and keeps its other fields', () => {
    expect(criterion(spec, 'depth')).toEqual({ ...criterion(pushUp, 'depth'), ideal_max: 100 });
  });

  it('takes everything else from the base', () => {
    expect(spec.criteria.map((c) => c.id)).toEqual(pushUp.criteria.map((c) => c.id));
    expect(criterion(spec, 'sag')).toEqual(criterion(pushUp, 'sag'));
    expect(spec.signals).toEqual(pushUp.signals);
    expect(spec.rep).toEqual(pushUp.rep);
    expect(spec.metrics).toEqual(pushUp.metrics);
  });

  it('merges cues by key', () => {
    expect(spec.cues.depth.fix.en).toBe('Go lower.');
    expect(spec.cues.depth.good).toEqual(pushUp.cues.depth.good);
  });

  it('takes the identity of the variant and records its base', () => {
    expect(spec.id).toBe('narrow_push_up');
    expect(spec.version).toBe(1);
    expect(spec.name.en).toBe('Narrow push-ups');
    expect(spec.base).toEqual({ id: 'push_up', version: pushUp.version });
  });

  it('leaves the base untouched', () => {
    expect(criterion(pushUp, 'pike')?.disabled).toBeUndefined();
  });

  it('rejects an unknown base, an unknown criterion and a variant of a variant', () => {
    expect(() => resolveSpec({ ...narrow, extends: 'bench_press' }, bases)).toThrow(/unknown base/);
    expect(() =>
      resolveSpec(
        { ...narrow, override: { criteria: [{ id: 'elbow_flare', ideal_max: 1 }] } },
        bases,
      ),
    ).toThrow(/elbow_flare/);
    expect(() =>
      resolveSpec(
        { ...narrow, id: 'x', extends: 'narrow_push_up' },
        { ...bases, narrow_push_up: spec },
      ),
    ).toThrow(/itself a variant/);
  });

  it('never scores a criterion the variant disables, and reports the base version', () => {
    const result = analyze(toSeries(load('synthetic-push_up').series), spec, 'en');
    if (!result.assessable) throw new Error(result.error);
    expect(result.reps.every((r) => r.criteria.pike?.disabled)).toBe(true);
    expect(result.base_spec).toBe(`push_up@${pushUp.version}`);
  });
});
