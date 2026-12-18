import { parseSpec, resolveSpec, type ExerciseSpec } from '../spec';
import backSquat from './back_squat.json';
import dumbbellRow from './dumbbell_row.json';
import hammerCurl from './hammer_curl.json';
import pushUp from './push_up.json';
import seatedShoulderPress from './seated_shoulder_press.json';

/**
 * Bundled exercise specs, same content as the Python reference (model/specs) so parity
 * holds. They are validated on load: a malformed spec fails fast instead of mis-scoring a set.
 */
const raw = {
  back_squat: backSquat,
  push_up: pushUp,
  hammer_curl: hammerCurl,
  seated_shoulder_press: seatedShoulderPress,
  dumbbell_row: dumbbellRow,
};

/** Variants of the specs above (model/specs/variants), keyed by their id. */
const rawVariants = {};

type BaseSpecId = keyof typeof raw;
export type SpecId = BaseSpecId | keyof typeof rawVariants;

const baseSpecs = Object.fromEntries(
  Object.entries(raw).map(([id, spec]) => [id, parseSpec(spec)]),
) as Record<BaseSpecId, ExerciseSpec>;

export const bundledSpecs = {
  ...baseSpecs,
  ...Object.fromEntries(
    Object.entries(rawVariants).map(([id, variant]) => [id, resolveSpec(variant, baseSpecs)]),
  ),
} as Record<SpecId, ExerciseSpec>;
