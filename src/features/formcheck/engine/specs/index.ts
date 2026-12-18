import { parseSpec, resolveSpec, type ExerciseSpec } from '../spec';
import backSquat from './back_squat.json';
import crunch from './crunch.json';
import dumbbellRow from './dumbbell_row.json';
import frontRaise from './front_raise.json';
import hammerCurl from './hammer_curl.json';
import hipThrust from './hip_thrust.json';
import lateralRaise from './lateral_raise.json';
import pushUp from './push_up.json';
import seatedShoulderPress from './seated_shoulder_press.json';
import tricepsDip from './triceps_dip.json';
import arnoldPress from './variants/arnold_press.json';
import closeGripPushUp from './variants/close_grip_push_up.json';
import crossBodyHammerCurl from './variants/cross_body_hammer_curl.json';
import declinePushUp from './variants/decline_push_up.json';
import diamondPushUp from './variants/diamond_push_up.json';
import gobletSquat from './variants/goblet_squat.json';
import inclinePushUp from './variants/incline_push_up.json';
import sumoSquat from './variants/sumo_squat.json';
import widePushUp from './variants/wide_push_up.json';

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
  triceps_dip: tricepsDip,
  front_raise: frontRaise,
  lateral_raise: lateralRaise,
  hip_thrust: hipThrust,
  crunch,
};

/** Variants of the specs above (model/specs/variants), keyed by their id. */
const rawVariants = {
  arnold_press: arnoldPress,
  close_grip_push_up: closeGripPushUp,
  cross_body_hammer_curl: crossBodyHammerCurl,
  decline_push_up: declinePushUp,
  diamond_push_up: diamondPushUp,
  goblet_squat: gobletSquat,
  incline_push_up: inclinePushUp,
  sumo_squat: sumoSquat,
  wide_push_up: widePushUp,
};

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
