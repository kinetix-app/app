import type { LeagueResultSummary, Post } from '../schemas';

export function makeLeagueResult(
  overrides: Partial<LeagueResultSummary> = {},
): LeagueResultSummary {
  return {
    result_id: 41,
    league_id: 9,
    league_name: 'Iron Squad',
    round_id: 14,
    round_frequency: 'weekly',
    scoring_rules: {
      formula: 'workout_count',
      minimum_workout_minutes: 0,
      daily_workout_limit: 1,
    },
    start_at: '2026-11-02T00:00:00Z',
    end_at: '2026-11-09T00:00:00Z',
    timezone: 'UTC',
    author_score: '4',
    author_position: 1,
    author_is_loser: false,
    participant_count: 3,
    loser_user_ids: [2],
    loser_names: ['Bob'],
    standings: [
      { user_id: 1, display_name: 'Alice', score: '4', position: 1, is_loser: false },
      { user_id: 3, display_name: 'Carol', score: '3', position: 2, is_loser: false },
      { user_id: 2, display_name: 'Bob', score: '1', position: 3, is_loser: true },
    ],
    selected_penalty: '50 burpees',
    ...overrides,
  };
}

export function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 10,
    caption: '',
    description: 'Leg day done',
    description_truncated: false,
    visibility: 'PUBLIC',
    type: 'SESSION',
    created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    author: { id: 2, display_name: 'Bob', has_picture: false },
    workout: {
      session_id: 7,
      title: 'Strength A',
      activity_type: 'gym',
      started_at: '2026-11-09T16:00:00Z',
      ended_at: '2026-11-09T16:45:00Z',
      duration_seconds: 2700,
      exercise_count: 2,
      set_count: 3,
      total_reps: 23,
      total_volume_kg: '1312.50',
      exercises: ['Bench press', 'Squat'],
    },
    league_id: null,
    league_name: null,
    league_result: null,
    media: [],
    like_count: 2,
    comment_count: 0,
    liked_by_me: false,
    is_mine: false,
    ...overrides,
  };
}
