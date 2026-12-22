import { z } from 'zod/v4';

export const entityId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const weightUnitSchema = z.enum(['kg', 'lb']);
export const weightSchema = z.object({
  value: z.string(),
  unit: weightUnitSchema,
});
const nullableStrings = z.array(z.string()).nullable();
export const exerciseSummarySchema = z.object({
  id: entityId,
  name: z.string(),
  activity_type: z.string(),
  body_parts: nullableStrings,
  target_muscles: nullableStrings,
  equipments: nullableStrings,
  image_url: z.string().nullable(),
  bookmarked: z.boolean().default(false),
  is_custom: z.boolean().default(false),
  form_check: z.boolean().default(false),
});
export const exerciseBookmarkSchema = z.object({
  exercise_id: entityId,
  bookmarked: z.boolean(),
});
export const bodyPartsSchema = z.object({ items: z.array(z.string()) });
export const exerciseCreatorSchema = z.object({
  id: entityId,
  display_name: z.string().nullable(),
});
export const exerciseSchema = z.object({
  id: entityId,
  name: z.string(),
  activity_type: z.string(),
  overview: z.string().nullable(),
  target_muscles: nullableStrings,
  secondary_muscles: nullableStrings,
  body_parts: nullableStrings,
  equipments: nullableStrings,
  instructions: nullableStrings,
  image_url: z.string().nullable(),
  video_url: z.string().nullable(),
  bookmarked: z.boolean().default(false),
  is_custom: z.boolean().default(false),
  form_check: z.boolean().default(false),
  is_creator: z.boolean().optional(),
  creator: exerciseCreatorSchema.nullable().optional(),
});
export const customExerciseActivitySchema = z.enum(['gym', 'cardio']);
export const exerciseOriginFilterSchema = z.enum(['all', 'catalogue', 'custom']);
export const customExerciseInputSchema = z.object({
  name: z.string().trim().min(1, 'Enter an exercise name.').max(150),
  overview: z.string().trim().max(1000).nullable().optional(),
  activity_type: customExerciseActivitySchema,
  body_parts: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
});
export type CustomExerciseActivity = z.infer<typeof customExerciseActivitySchema>;
export type ExerciseOriginFilter = z.infer<typeof exerciseOriginFilterSchema>;
export type CustomExerciseInput = z.infer<typeof customExerciseInputSchema>;
export const setSchema = z.object({
  set_number: z.number().int().positive(),
  reps: z.number().int().nullable(),
  weight_kg: z.string().nullable(),
  weight: weightSchema.nullable().optional(),
  duration_seconds: z.number().int().nullable(),
  distance_km: z.string().nullable(),
});
export const exerciseHistoryPageSchema = z.object({
  items: z.array(
    z.object({
      session_id: entityId,
      started_at: z.iso.datetime({ offset: true }),
      ended_at: z.iso.datetime({ offset: true }),
      name: z.string(),
      activity_type: z.string(),
      sets: z.array(setSchema),
    }),
  ),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});
export const exerciseEvolutionSchema = z.object({
  exercise_id: entityId,
  activity_type: z.string(),
  weight_unit: weightUnitSchema,
  distance_unit: z.enum(['km', 'mi']),
  days: z.array(
    z.object({
      date: z.iso.date(),
      estimated_1rm: z.string().nullable(),
      weight: z.string().nullable(),
      volume: z.string().nullable(),
      reps: z.number().int().nullable(),
      distance: z.string().nullable(),
      duration_seconds: z.number().int().nullable(),
      volume_partial: z.boolean(),
    }),
  ),
});
export type EvolutionDay = z.infer<typeof exerciseEvolutionSchema>['days'][number];
export type ExerciseHistoryItem = z.infer<typeof exerciseHistoryPageSchema>['items'][number];
export const slotSchema = z.object({
  id: entityId,
  exercise_order: z.number().int().positive(),
  exercise: exerciseSchema,
  notes: z.string().nullable(),
  default_sets: z.array(setSchema),
  sets: z.array(setSchema),
  sets_source: z.enum(['routine', 'latest_session']),
});
export const routineSummarySchema = z.object({
  id: entityId,
  name: z.string(),
  notes: z.string().nullable(),
  exercise_count: z.number().int().nonnegative(),
  last_performed_at: z.iso.datetime({ offset: true }).nullable(),
  activity_type: z.literal('gym'),
  image_url: z
    .string()
    .regex(/^\/api\/v1\/routines\/[1-9]\d*\/picture(?:\?v=[a-zA-Z0-9-]+)?$/)
    .nullable(),
});
export const routineSchema = routineSummarySchema.extend({
  exercises: z.array(slotSchema),
});
export const exercisePageSchema = z.object({
  items: z.array(exerciseSummarySchema),
  limit: z.number().int(),
  offset: z.number().int(),
});
export const routinePageSchema = z.object({
  items: z.array(routineSummarySchema),
  limit: z.number().int(),
  offset: z.number().int(),
});
const decimalWeightSchema = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Use decimal text with at most six decimals.');
export function validWeight(value: string, unit: 'kg' | 'lb', decimals = 6) {
  return (
    new RegExp(String.raw`^\d+(\.\d{1,${decimals}})?$`).test(value) &&
    Number(value) * (unit === 'lb' ? 0.45359237 : 1) >= 0.0000005 &&
    Number(value) * (unit === 'lb' ? 0.45359237 : 1) <= 999999.99
  );
}
export const weightInputSchema = z
  .object({ value: decimalWeightSchema, unit: weightUnitSchema })
  .refine((v) => validWeight(v.value, v.unit), 'Weight must be positive and at most 999999.99 kg.');
const cardioSetSchema = z.strictObject({
  duration_seconds: z.number().int().min(0).max(2147483647),
  distance_km: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .refine((v) => Number(v) <= 999999.99),
});
export const plannedSetSchema = z.union([
  cardioSetSchema,
  z.strictObject({
    reps: z.number().int().min(1).max(2147483647),
    weight_kg: decimalWeightSchema.refine((v) => validWeight(v, 'kg'), 'Weight is too large.'),
  }),
  z.strictObject({ reps: z.number().int().min(1).max(2147483647), weight: weightInputSchema }),
]);
export const routineInputSchema = z.object({
  notes: z.string().trim().max(1000).nullable().optional(),
  name: z.string().trim().min(1, 'Enter a routine name.').max(150),
  exercises: z
    .array(
      z.object({
        id: entityId.optional(),
        exercise_id: entityId,
        sets: z.array(plannedSetSchema).max(100).optional(),
      }),
    )
    .min(1, 'Add at least one exercise.')
    .max(500),
});
export type ExerciseSummary = z.infer<typeof exerciseSummarySchema>;
export type ExerciseBookmark = z.infer<typeof exerciseBookmarkSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type RoutineSummary = z.infer<typeof routineSummarySchema>;
export type Routine = z.infer<typeof routineSchema>;
export type RoutineInput = z.infer<typeof routineInputSchema>;

export const completionInputSchema = z
  .object({
    client_session_id: z.uuid(),
    routine_id: entityId.nullable().optional(),
    started_at: z.iso.datetime({ offset: true }),
    ended_at: z.iso.datetime({ offset: true }),
    exercises: z
      .array(
        z.object({
          exercise_id: entityId,
          sets: z
            .array(
              z.union([
                cardioSetSchema,
                z.object({
                  reps: z.number().int().min(1).max(2147483647),
                  weight: weightInputSchema,
                }),
              ]),
            )
            .max(100),
        }),
      )
      .max(500),
  })
  .refine((v) => Date.parse(v.ended_at) >= Date.parse(v.started_at), 'End must follow start.');
// The default also supports responses from servers that predate workout titles.
export const workoutTitleSchema = z.string().trim().min(1).default('Training session');

export const sessionUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Enter a workout title.').max(150),
  exercises: z
    .array(
      z.object({
        exercise_id: entityId,
        sets: z.array(plannedSetSchema).max(100),
      }),
    )
    .min(1, 'Add at least one exercise with at least one set.')
    .max(500)
    .refine(
      (items) => items.some((item) => item.sets.length > 0),
      'Add at least one exercise with at least one set.',
    ),
});
export type SessionUpdateInput = z.infer<typeof sessionUpdateSchema>;

export const completedSessionSchema = z.object({
  id: entityId,
  client_session_id: z.uuid().nullable(),
  routine_id: entityId.nullable(),
  title: workoutTitleSchema,
  activity_type: z.string(),
  state: z.literal('completed'),
  started_at: z.iso.datetime({ offset: true }),
  ended_at: z.iso.datetime({ offset: true }),
  total_reps: z.number().int().nonnegative().optional(),
  total_volume_kg: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .optional(),
  has_closed_league_round: z.boolean().optional(),
  exercises: z.array(
    z.object({
      id: entityId,
      exercise_order: z.number().int().positive(),
      exercise: exerciseSchema,
      sets: z.array(setSchema.extend({ weight: weightSchema.nullable() })),
    }),
  ),
});
export const sessionPageSchema = z.object({
  items: z.array(completedSessionSchema),
  limit: z.number().int(),
  offset: z.number().int(),
});
export type WeightUnit = z.infer<typeof weightUnitSchema>;
export type CompletionInput = z.infer<typeof completionInputSchema>;
export type CompletedSession = z.infer<typeof completedSessionSchema>;

export const draftSnapshotSchema = z.object({
  routine_id: entityId.nullable(),
  jam_id: entityId.nullable().optional(),
  name: z.string().min(1).max(150),
  started_at: z.iso.datetime({ offset: true }),
  exercises: z
    .array(
      z.object({
        client_id: z.uuid(),
        exercise_id: entityId,
        sets: z
          .array(
            z.object({
              client_id: z.uuid(),
              reps: z.number().int().min(1).max(2147483647).nullable(),
              weight: weightInputSchema.nullable(),
              duration_seconds: z.number().int().nullable().optional(),
              distance_km: z.string().nullable().optional(),
              completed: z.boolean(),
            }),
          )
          .max(100),
      }),
    )
    .max(500),
});
export const serverDraftSchema = draftSnapshotSchema.extend({
  exercises: z
    .array(
      z.object({
        client_id: z.uuid(),
        exercise_id: entityId,
        sets: z
          .array(
            z.object({
              client_id: z.uuid(),
              reps: z.number().int().nullable(),
              weight: weightSchema.nullable(),
              duration_seconds: z.number().int().nullable().optional(),
              distance_km: z.string().nullable().optional(),
              completed: z.boolean(),
            }),
          )
          .max(100),
      }),
    )
    .max(500),
  client_session_id: z.uuid(),
  state: z.literal('draft'),
});
export type DraftSnapshot = z.infer<typeof draftSnapshotSchema>;
export type ServerDraft = z.infer<typeof serverDraftSchema>;

export const exerciseConfigurationSchema = z.object({
  exercise_id: entityId,
  sets: z.array(setSchema),
});
export type ExerciseConfiguration = z.infer<typeof exerciseConfigurationSchema>;
