import { z } from 'zod/v4';
import type { ExerciseSpec } from './engine/spec';
import { bundledSpecs, type SpecId } from './engine/specs';
import profilesJson from './profiles.json';
import type { NotAssessableReason } from './reasons';

type Plural = { one: string; other: string };

/** One thing the analyzer can flag on a repetition. Wording lives here, not in the analyzer. */
export type FormCheck = {
  id: string;
  /** Short name, for example "Depth". */
  label: string;
  /** `{reps}` is replaced with the affected repetitions, for example "4 and 5". */
  title: Plural;
  explanation: string;
  /** Short word shown on an affected repetition. */
  repLabel: string;
  /** Advice for the next set. */
  tip: string;
  /** Said when the check passed on every rep; defaults to the spec's positive cue. */
  praise?: string;
};

export type FormCheckProfile = {
  id: string;
  /** The technique-engine spec that analyzes this exercise; check ids are its criterion ids. */
  specId: SpecId;
  name: string;
  /** Exercise names this profile applies to. Compared after normalising case and punctuation. */
  exerciseNames: string[];
  camera: { view: string; hint: string; checklist: string[] };
  checks: FormCheck[];
  /** Replaces the generic wording of a not-assessable reason for this exercise. */
  reasonOverrides?: Record<string, NotAssessableReason>;
  /** Set on a variant profile: the family profile it inherits its wording from. */
  baseProfileId?: string;
};

const plural = z.object({ one: z.string(), other: z.string() });
const reason = z.object({ title: z.string(), explanation: z.string(), fixes: z.array(z.string()) });
const specId = z.enum(Object.keys(bundledSpecs) as [SpecId, ...SpecId[]]);
const camera = z.object({ view: z.string(), hint: z.string(), checklist: z.array(z.string()) });
const check = z.object({
  id: z.string(),
  label: z.string(),
  title: plural,
  explanation: z.string(),
  repLabel: z.string(),
  tip: z.string(),
  praise: z.string().optional(),
});
/** A variant exercise of a family: its own spec, names and only the wording that differs. */
const variantSchema = z.object({
  id: z.string(),
  specId,
  name: z.string(),
  exerciseNames: z.array(z.string()).min(1),
  camera: camera.partial().optional(),
  checks: z.array(check.partial().required({ id: true })).optional(),
});
const profileSchema = z.object({
  id: z.string(),
  specId,
  name: z.string(),
  exerciseNames: z.array(z.string()).min(1),
  camera,
  checks: z.array(check),
  reasonOverrides: z.record(z.string(), reason).optional(),
  variants: z.array(variantSchema).optional(),
});
export type ProfileEntry = z.infer<typeof profileSchema>;
type VariantEntry = z.infer<typeof variantSchema>;

type Specs = Record<string, ExerciseSpec>;

function variantProfile(
  family: FormCheckProfile,
  variant: VariantEntry,
  specs: Specs,
): FormCheckProfile {
  const spec = specs[variant.specId];
  if (spec?.base?.id !== family.specId) {
    throw new Error(`${variant.id}: spec ${variant.specId} does not extend ${family.specId}`);
  }
  const patches = variant.checks ?? [];
  const unknown = patches.filter((p) => !family.checks.some((c) => c.id === p.id));
  if (unknown.length) {
    throw new Error(
      `${variant.id}: checks not in ${family.id}: ${unknown.map((p) => p.id).join(', ')}`,
    );
  }
  return {
    ...family,
    id: variant.id,
    specId: variant.specId,
    name: variant.name,
    exerciseNames: variant.exerciseNames,
    camera: { ...family.camera, ...variant.camera },
    // A criterion the variant disables is never scored, so it has no wording either.
    checks: family.checks
      .filter((c) => !spec.criteria.find((k) => k.id === c.id)?.disabled)
      .map((c) => ({ ...c, ...patches.find((p) => p.id === c.id) })),
    baseProfileId: family.id,
  };
}

/** Family profiles followed by their variants, each a complete profile. */
export function resolveProfiles(
  entries: ProfileEntry[],
  specs: Specs = bundledSpecs,
): FormCheckProfile[] {
  const resolved = entries.flatMap(({ variants = [], ...family }) => [
    family,
    ...variants.map((v) => variantProfile(family, v, specs)),
  ]);
  const ids = resolved.map((p) => p.id);
  const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (repeated.length) throw new Error(`repeated form-check profile ids: ${repeated.join(', ')}`);
  return resolved;
}

/**
 * The app's copy per exercise lives in profiles.json (data, like the engine specs); it is
 * validated on load so a malformed entry fails fast instead of showing broken text.
 */
export const formCheckProfiles: FormCheckProfile[] = resolveProfiles(
  z.array(profileSchema).parse(profilesJson),
);

const normalize = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The profile for an exercise, or undefined when form check is not available for it. */
export function profileForExercise(
  exerciseName: string,
  profiles: FormCheckProfile[] = formCheckProfiles,
): FormCheckProfile | undefined {
  const name = normalize(exerciseName);
  return profiles.find((profile) => profile.exerciseNames.some((n) => normalize(n) === name));
}

/**
 * Every catalogue name that has a form-check profile, normalized like the API's exact_name
 * filter (lowercase letters and digits, single spaces), for listing only supported exercises.
 */
export function formCheckExerciseNames(profiles: FormCheckProfile[] = formCheckProfiles): string[] {
  return [...new Set(profiles.flatMap((profile) => profile.exerciseNames.map(normalize)))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

export function profileById(
  id: string,
  profiles: FormCheckProfile[] = formCheckProfiles,
): FormCheckProfile | undefined {
  return profiles.find((profile) => profile.id === id);
}
