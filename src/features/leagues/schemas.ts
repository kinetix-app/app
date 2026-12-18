import { z } from 'zod/v4';

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const roundFrequencySchema = z.enum(['weekly', 'biweekly', 'monthly']);
export type RoundFrequency = z.infer<typeof roundFrequencySchema>;
export const scoringFormulaSchema = z.enum(['gym_volume', 'workout_count', 'training_minutes']);
export type ScoringFormula = z.infer<typeof scoringFormulaSchema>;
export const minimumWorkoutMinutes = [0, 10, 20, 30] as const;
export const dailyWorkoutLimits = [1, 2, 3, null] as const;
export const scoringRulesSchema = z.object({
  formula: scoringFormulaSchema,
  minimum_workout_minutes: z.literal(minimumWorkoutMinutes),
  daily_workout_limit: z.literal(dailyWorkoutLimits),
});
export type ScoringRules = z.infer<typeof scoringRulesSchema>;
export const legacyScoringRules: Readonly<ScoringRules> = {
  formula: 'gym_volume',
  minimum_workout_minutes: 0,
  daily_workout_limit: 1,
};
export const leaguePicturePathSchema = z
  .string()
  .regex(/^\/api\/v1\/leagues\/[1-9]\d*\/picture(?:\?v=[a-zA-Z0-9-]+)?$/);
export const memberPicturePathSchema = z
  .string()
  .regex(/^\/api\/v1\/leagues\/[1-9]\d*\/members\/[1-9]\d*\/picture(?:\?v=[a-zA-Z0-9-]+)?$/);
export const memberPictureSchema = z.union([
  memberPicturePathSchema,
  z.url({ protocol: /^https$/ }).max(2048),
]);
export const leagueSchema = z.object({
  id,
  name: z.string(),
  picture_url: leaguePicturePathSchema.nullable().default(null),
  timezone: z.string().nullable(),
  role: z.string().nullable(),
  round_frequency: roundFrequencySchema.default('weekly'),
  scoring_rules: scoringRulesSchema.default(legacyScoringRules),
});
export const leagueDetailSchema = leagueSchema.extend({
  creator_id: id,
  created_at: z.string(),
  description: z.string().nullable().default(null),
  members: z.array(
    z.object({
      user_id: id,
      display_name: z.string().nullable(),
      picture_url: memberPictureSchema.nullable().default(null),
      role: z.string().nullable(),
      joined_at: z.string().nullable(),
    }),
  ),
});
export const createdLeagueSchema = leagueSchema.extend({
  created_at: z.string(),
  description: z.string().nullable().default(null),
});
export const invitationSchema = z.object({ token: z.string().min(1), expires_at: z.string() });
export const previewSchema = z.object({
  already_member: z.boolean(),
  league_id: id,
  name: z.string(),
  expires_at: z.iso.datetime({ offset: true }),
  created_at: z.iso.datetime({ offset: true }),
  timezone: z.string().nullable(),
  member_count: z.number().int().nonnegative(),
  description: z.string().nullable(),
  has_picture: z.boolean(),
});
export type InvitationPreview = z.infer<typeof previewSchema>;
export const descriptionLimit = 500;
export const nameSchema = z.string().trim().min(1, 'Enter a league name.').max(200);
export const createSchema = z.object({
  name: nameSchema,
  description: z.string().trim().min(1).max(descriptionLimit).nullable().optional(),
  timezone: z
    .string()
    .trim()
    .min(1, 'Enter a timezone.')
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, 'Enter a valid IANA timezone.'),
  round_frequency: roundFrequencySchema.default('weekly'),
  scoring_rules: scoringRulesSchema.default(legacyScoringRules),
});
export const leagueListItemSchema = leagueSchema.extend({
  member_count: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  current_week_position: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),
});
export const leagueListSchema = z.array(leagueListItemSchema);
export function invitationToken(value: string) {
  const input = value.trim();
  if (!input) return '';
  try {
    const url = new URL(input);
    return decodeURIComponent(url.pathname.split('/').findLast(Boolean) ?? '');
  } catch {
    return input;
  }
}

const integerString = z.string().regex(/^\d+$/);
const decimalString = z.string().regex(/^\d+(?:\.\d+)?$/);
const calculationSchema = z.object({
  volume_kg_reps: decimalString.nullable(),
  duration_us: integerString,
  body_weight_kg: decimalString.nullable(),
  formula_version: z.string(),
});
export const standingSchema = z.object({
  user_id: id,
  display_name: z.string().nullable(),
  picture_url: memberPictureSchema.nullable().default(null),
  score: integerString,
  position: z.number().int().positive(),
});
export const standingsSchema = z.object({
  timezone: z.string(),
  current_round_id: id,
  rounds: z.array(
    z.object({
      id,
      start_at: z.string(),
      end_at: z.string(),
      scoring_rules: scoringRulesSchema.default(legacyScoringRules),
      standings: z.array(standingSchema),
      contributions: z.array(
        z.object({
          user_id: id,
          local_day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          score: integerString,
          calculation: calculationSchema.extend({ session_id: id }).optional(),
        }),
      ),
    }),
  ),
  general: z.array(standingSchema),
});
export type Standings = z.infer<typeof standingsSchema>;

export const pendingResultsSchema = z.array(
  z.object({
    id,
    round_id: id,
    start_at: z.string(),
    end_at: z.string(),
    standings: z.array(standingSchema),
    loser_user_ids: z.array(id),
    penalty_options: z.array(z.string().min(1)).max(20).optional(),
  }),
);
export type PendingResult = z.infer<typeof pendingResultsSchema>[number];

export const leagueRoundResultItemSchema = z.object({
  result_id: id,
  round_id: id,
  start_at: z.iso.datetime({ offset: true }),
  end_at: z.iso.datetime({ offset: true }),
  author_score: integerString.nullable(),
  author_position: z.number().int().positive().nullable(),
  author_is_loser: z.boolean(),
  has_penalty: z.boolean(),
  selected_penalty: z.string().nullable(),
  already_shared: z.boolean(),
});
export const leagueRoundResultsSchema = z.array(leagueRoundResultItemSchema);
export type LeagueRoundResultItem = z.infer<typeof leagueRoundResultItemSchema>;

export type ComposeLeagueResult = Readonly<{
  leagueId: number;
  resultId: number;
  mode: 'result' | 'penalty';
}>;

export type LeagueDetail = z.infer<typeof leagueDetailSchema>;

const roundDates = {
  start_at: z.iso.datetime({ offset: true }),
  end_at: z.iso.datetime({ offset: true }),
};
export const roundsSchema = z.object({
  timezone: z.string(),
  current_round_id: id,
  rounds: z.array(
    z.object({
      id,
      ...roundDates,
      round_frequency: roundFrequencySchema,
      scoring_rules: scoringRulesSchema,
    }),
  ),
  last_round_loser_user_ids: z.array(id).optional(),
  last_round_loser_streaks: z.record(z.string(), z.number().int().positive()).optional(),
});
export type LeagueRound = z.infer<typeof roundsSchema>['rounds'][number];
export const standingsPageSchema = z.object({
  items: z.array(standingSchema),
  next_offset: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),
});
const scoreHistoryItemSchema = z.object({
  ...roundDates,
  round_id: id,
  local_day: z.iso.date(),
  score: integerString,
  session_id: id,
  ended_at: z.iso.datetime({ offset: true }),
  calculation: calculationSchema.nullish(),
});
export const scoreHistoryPageSchema = z.object({
  items: z.array(scoreHistoryItemSchema),
  next_before: z.iso.date().nullable(),
  next_before_session_id: id.nullable().optional(),
});
export type StandingRow = z.infer<typeof standingSchema>;
export type ScoreHistoryItem = z.infer<typeof scoreHistoryItemSchema>;
export type ScoreHistoryMember = Pick<StandingRow, 'user_id' | 'display_name' | 'picture_url'>;

export const timezonesSchema = z.array(z.string().min(1));

export const contributionsPageSchema = standingsPageSchema.extend({
  items: z.array(
    scoreHistoryItemSchema.extend({
      user_id: id,
      display_name: z.string().nullable(),
      picture_url: memberPictureSchema.nullable(),
    }),
  ),
});
export type LeagueContribution = z.infer<typeof contributionsPageSchema>['items'][number];

const directInvitationPersonSchema = z.object({
  id,
  display_name: z.string().nullable(),
  has_picture: z.boolean().default(false),
});

export const leagueInvitableFriendSchema = z.object({
  user: directInvitationPersonSchema,
  pending_invitation: z.boolean(),
});
export const leagueInvitableFriendListSchema = z.array(leagueInvitableFriendSchema);
export type LeagueInvitableFriend = z.infer<typeof leagueInvitableFriendSchema>;

export const notifiedLeagueResultSchema = z.object({
  league_name: z.string(),
  start_at: z.string(),
  end_at: z.string(),
  standings: z.array(
    z.object({
      user_id: id,
      display_name: z.string().nullable(),
      position: z.number(),
      score: z.union([z.string(), z.number()]),
    }),
  ),
  penalty: z.string().nullable(),
});

export const directLeagueInvitationSchema = z.object({
  id,
  league_id: id,
  league_name: z.string(),
  description: z.string().nullable(),
  member_count: z.number().int().nonnegative(),
  inviter: directInvitationPersonSchema,
  recipient_id: id,
  status: z.enum(['pending', 'accepted', 'declined', 'expired']),
  already_member: z.boolean(),
  created_at: z.iso.datetime({ offset: true }),
});
export const directLeagueInvitationListSchema = z.array(directLeagueInvitationSchema);
export type DirectLeagueInvitation = z.infer<typeof directLeagueInvitationSchema>;
