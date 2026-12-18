import { z } from 'zod/v4';
import { personSchema } from '@/features/friends/schemas';
import { workoutSetSchema } from '@/features/feed/schemas';

const entityId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const instant = z.iso.datetime({ offset: true });

export const jamSummarySchema = z.object({
  id: entityId,
  title: z.string(),
  creator: personSchema,
  created_at: instant,
  expires_at: instant,
  ended_at: instant.nullable(),
  // Who ended the Jam for everyone (Kinetix-043); null while open or if it expired.
  ended_by: personSchema.nullable().optional(),
  // Why it is closed: someone ended it, everyone finished training, or it ran out of time.
  end_reason: z
    .enum(['ended_by_participant', 'everyone_finished', 'expired'])
    .nullable()
    .optional(),
  is_open: z.boolean(),
  is_creator: z.boolean(),
  participant_count: z.number().int().nonnegative(),
});
export const jamDetailSchema = jamSummarySchema.extend({
  participants: z.array(
    z.object({ person: personSchema, joined_at: instant, finished: z.boolean() }),
  ),
  my_session_id: entityId.nullable(),
});
export const jamListSchema = z.object({ items: z.array(jamSummarySchema) });
export const jamLinkSchema = z.object({ token: z.string().min(1), expires_at: instant });
export const jamCreatedSchema = z.object({ jam: jamDetailSchema, link: jamLinkSchema });
export const jamInvitationSchema = z.object({
  jam_id: entityId,
  title: z.string(),
  creator: personSchema,
  participant_count: z.number().int().nonnegative(),
  expires_at: instant,
  already_joined: z.boolean(),
});

export const jamProgressParticipantSchema = z.object({
  person: personSchema,
  status: z.enum(['joined', 'training', 'finished']),
  exercises: z.array(
    z.object({
      exercise_id: entityId,
      name: z.string(),
      image_url: z.string().nullable().optional(),
      sets: z.array(workoutSetSchema),
    }),
  ),
});

export const jamProgressSchema = z.object({
  participants: z.array(jamProgressParticipantSchema),
});

/** Messages of the Jam live socket (Kinetix-038). */
export const jamLiveMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.enum(['snapshot', 'jam']),
    jam: jamDetailSchema,
    progress: jamProgressSchema,
  }),
  z.object({
    type: z.literal('participant'),
    jam_id: entityId,
    participant_id: entityId,
    client_session_id: z.string().nullable(),
    session_id: entityId.nullable(),
    participant: jamProgressParticipantSchema,
  }),
  z.object({ type: z.literal('pong') }),
]);

export type JamSummary = z.infer<typeof jamSummarySchema>;
export type JamProgress = z.infer<typeof jamProgressSchema>;
export type JamLiveMessage = z.infer<typeof jamLiveMessageSchema>;
export type JamDetail = z.infer<typeof jamDetailSchema>;
export type JamInvitation = z.infer<typeof jamInvitationSchema>;

export const jamInvitableFriendSchema = z.object({
  user: personSchema,
  pending_invitation: z.boolean(),
});
export const jamInvitableFriendListSchema = z.array(jamInvitableFriendSchema);
export type JamInvitableFriend = z.infer<typeof jamInvitableFriendSchema>;

export const directJamInvitationSchema = z.object({
  id: entityId,
  jam_id: entityId,
  title: z.string(),
  creator: personSchema,
  participant_count: z.number().int().nonnegative(),
  expires_at: instant,
  is_open: z.boolean(),
  already_joined: z.boolean(),
  status: z.enum(['pending', 'accepted', 'declined']),
  created_at: instant,
});
export const directJamInvitationListSchema = z.array(directJamInvitationSchema);
export type DirectJamInvitation = z.infer<typeof directJamInvitationSchema>;
