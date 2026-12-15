import { z } from 'zod/v4';
import {
  legacyScoringRules,
  roundFrequencySchema,
  scoringRulesSchema,
} from '@/features/leagues/schemas';
import { exerciseSummarySchema, workoutTitleSchema } from '@/features/training/schemas';

const entityId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const count = z.number().int().nonnegative();

export const MAX_POST_CAPTION = 160;
export const MAX_POST_DESCRIPTION = 2200;
export const FEED_DESCRIPTION_LIMIT = 150;
export const DETAIL_DESCRIPTION_LIMIT = 200;
export const MAX_COMMENT_TEXT = 1000;
export const MAX_POST_IMAGES = 5;

/** Only the authenticated media route is ever requested; never an arbitrary server URL. */
export const mediaPathSchema = z.string().regex(/^\/api\/v1\/posts\/\d+\/media\/\d+$/);

export const postAuthorSchema = z.object({
  id: entityId,
  display_name: z.string().nullable(),
  has_picture: z.boolean().default(false),
});

export const workoutSummarySchema = z.object({
  session_id: entityId,
  title: workoutTitleSchema,
  activity_type: z.string(),
  started_at: z.iso.datetime({ offset: true }),
  ended_at: z.iso.datetime({ offset: true }),
  duration_seconds: count,
  exercise_count: count,
  set_count: count,
  total_reps: count,
  // Decimal text in kilograms, rounded by the backend to 0.01 kg.
  total_volume_kg: z.string().regex(/^\d+(\.\d+)?$/),
  exercises: z.array(z.string()),
  // The Jam the workout was done in; on posts only when the author chose to show it.
  jam: z
    .object({ id: entityId, title: z.string(), partners: z.array(postAuthorSchema) })
    .nullable()
    .optional(),
});

export const workoutOptionsSchema = z.object({
  items: z.array(workoutSummarySchema).max(5),
  selected: workoutSummarySchema.nullable(),
});

const decimalText = z.string().regex(/^\d+(\.\d+)?$/);

export const workoutSetSchema = z.object({
  set_number: z.number().int(),
  reps: count.nullable(),
  weight_kg: decimalText.nullable(),
  duration_seconds: count.nullable(),
  distance_km: decimalText.nullable(),
});

export const workoutDetailSchema = workoutSummarySchema.extend({
  detailed_exercises: z.array(
    z.object({
      exercise_id: entityId,
      name: z.string(),
      image_url: z.string().nullable().optional(),
      sets: z.array(workoutSetSchema),
    }),
  ),
});

/** Each participant's own finished workout in a collaborative Jam post, author first. */
export const collaboratorWorkoutsSchema = z.object({
  items: z.array(
    z.object({
      person: postAuthorSchema,
      is_author: z.boolean(),
      workout: workoutDetailSchema,
    }),
  ),
});

export const workoutTemplateSchema = z.object({
  title: workoutTitleSchema,
  exercises: z.array(
    z.object({ exercise: exerciseSummarySchema, sets: z.array(workoutSetSchema) }),
  ),
  skipped_exercises: z.array(z.string()),
  unsaved_custom_exercises: z.array(z.object({ id: entityId, name: z.string() })).default([]),
});

export type WorkoutTemplate = z.infer<typeof workoutTemplateSchema>;

export const leagueResultStandingSchema = z.object({
  user_id: entityId,
  display_name: z.string().nullable(),
  score: z.string().regex(/^\d+$/),
  position: z.number().int().positive(),
  is_loser: z.boolean(),
});

export const leagueResultSummarySchema = z.object({
  result_id: entityId,
  league_id: entityId,
  league_name: z.string(),
  round_id: entityId,
  round_frequency: roundFrequencySchema.default('weekly'),
  scoring_rules: scoringRulesSchema.default(legacyScoringRules),
  start_at: z.iso.datetime({ offset: true }),
  end_at: z.iso.datetime({ offset: true }),
  timezone: z.string().nullable(),
  author_score: z.string().regex(/^\d+$/).nullable(),
  author_position: z.number().int().positive().nullable(),
  author_is_loser: z.boolean(),
  participant_count: count,
  loser_user_ids: z.array(entityId),
  loser_names: z.array(z.string()),
  standings: z.array(leagueResultStandingSchema),
  selected_penalty: z.string().nullable(),
});

export const leagueResultOptionsSchema = z.object({
  items: z.array(leagueResultSummarySchema),
  selected: leagueResultSummarySchema.nullable(),
  selected_already_shared: z.boolean().default(false),
});

export const postSchema = z
  .object({
    id: entityId,
    caption: z.string().default(''),
    description: z.string().optional(),
    description_truncated: z.boolean().default(false),
    text: z.string().optional(),
    visibility: z.enum(['PUBLIC', 'FRIENDS', 'PRIVATE', 'LEAGUE']),
    type: z.enum(['SESSION', 'LEAGUE_PENALTY', 'LEAGUE_RESULT', 'GENERAL']),
    created_at: z.iso.datetime({ offset: true }),
    author: postAuthorSchema,
    workout: workoutSummarySchema.nullable(),
    league_id: entityId.nullable().optional().default(null),
    league_name: z.string().nullable().optional().default(null),
    league_result: leagueResultSummarySchema.nullable().optional().default(null),
    media: z.array(
      z.object({
        id: entityId,
        type: z.enum(['IMAGE', 'VIDEO']),
        order: z.number().int(),
        url: mediaPathSchema,
      }),
    ),
    like_count: count,
    comment_count: count,
    liked_by_me: z.boolean(),
    is_mine: z.boolean(),
  })
  .transform(({ description, text, ...post }) => ({
    ...post,
    description: description ?? text ?? '',
  }));

export const postPageSchema = z.object({
  items: z.array(postSchema),
  next_before_id: entityId.nullable(),
});

export const likeSchema = z.object({ liked: z.boolean(), like_count: count });

export const commentSchema = z.object({
  id: entityId,
  post_id: entityId,
  author: postAuthorSchema,
  comment: z.string(),
  created_at: z.iso.datetime({ offset: true }),
  is_mine: z.boolean(),
});

export const commentPageSchema = z.object({
  items: z.array(commentSchema),
  next_after_id: entityId.nullable(),
});

export const commentInputSchema = z.object({
  comment: z.string().trim().min(1).max(MAX_COMMENT_TEXT),
});

export type Post = z.infer<typeof postSchema>;
export type PostPage = z.infer<typeof postPageSchema>;
export type WorkoutSummary = z.infer<typeof workoutSummarySchema>;
export type WorkoutDetail = z.infer<typeof workoutDetailSchema>;
export type CollaboratorWorkout = z.infer<typeof collaboratorWorkoutsSchema>['items'][number];
export type WorkoutSet = WorkoutDetail['detailed_exercises'][number]['sets'][number];
export type LeagueResultSummary = z.infer<typeof leagueResultSummarySchema>;
export type LeagueResultOptions = z.infer<typeof leagueResultOptionsSchema>;
export type LeaguePostType = 'LEAGUE_RESULT' | 'LEAGUE_PENALTY';
export type Comment = z.infer<typeof commentSchema>;
export type CommentPage = z.infer<typeof commentPageSchema>;
export type PostVisibility = 'PUBLIC' | 'FRIENDS' | 'PRIVATE' | 'LEAGUE';
