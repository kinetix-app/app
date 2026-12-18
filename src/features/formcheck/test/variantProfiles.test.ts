import { bundledSpecs } from '../engine';
import { resolveSpec } from '../engine/spec';
import { formCheckProfiles, resolveProfiles, type ProfileEntry } from '../profiles';

const narrowSpec = resolveSpec(
  {
    id: 'narrow_push_up',
    extends: 'push_up',
    version: 1,
    name: { es: 'Flexiones estrechas', en: 'Narrow push-ups' },
    override: { criteria: [{ id: 'pike', disabled: true }] },
  },
  bundledSpecs,
);
const specs = { ...bundledSpecs, narrow_push_up: narrowSpec };
const pushUp = formCheckProfiles.find((p) => p.id === 'push-up')!;

function family(variant: Record<string, unknown>): ProfileEntry[] {
  return [{ ...pushUp, variants: [variant] } as ProfileEntry];
}

describe('variant profiles', () => {
  const [base, narrow] = resolveProfiles(
    family({
      id: 'narrow-push-up',
      specId: 'narrow_push_up',
      name: 'Narrow push-up',
      exerciseNames: ['diamond push up'],
      camera: { hint: 'Film from the side, hands under your chest.' },
      checks: [{ id: 'depth', tip: 'Elbows brush your ribs on the way down.' }],
    }),
    specs,
  );

  it('keeps the family profile as it is', () => {
    expect(base).toEqual(pushUp);
  });

  it('inherits the family wording and overrides only what it sets', () => {
    expect(narrow).toMatchObject({
      id: 'narrow-push-up',
      specId: 'narrow_push_up',
      baseProfileId: 'push-up',
      exerciseNames: ['diamond push up'],
    });
    expect(narrow.camera).toEqual({
      ...pushUp.camera,
      hint: 'Film from the side, hands under your chest.',
    });
    const depth = narrow.checks.find((c) => c.id === 'depth');
    expect(depth).toEqual({
      ...pushUp.checks.find((c) => c.id === 'depth'),
      tip: 'Elbows brush your ribs on the way down.',
    });
  });

  it('drops the checks of criteria the variant disables', () => {
    expect(narrow.checks.map((c) => c.id)).not.toContain('pike');
    expect(narrow.checks).toHaveLength(pushUp.checks.length - 1);
  });

  it('rejects a spec from another family, an unknown check and a repeated id', () => {
    const variant = {
      id: 'narrow-push-up',
      specId: 'narrow_push_up',
      name: 'N',
      exerciseNames: ['n'],
    };
    expect(() => resolveProfiles(family({ ...variant, specId: 'back_squat' }), specs)).toThrow(
      /does not extend push_up/,
    );
    expect(() =>
      resolveProfiles(family({ ...variant, checks: [{ id: 'elbow_flare', tip: 'x' }] }), specs),
    ).toThrow(/elbow_flare/);
    expect(() => resolveProfiles(family({ ...variant, id: 'push-up' }), specs)).toThrow(/repeated/);
  });
});
