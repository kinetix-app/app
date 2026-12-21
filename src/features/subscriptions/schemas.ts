import { z } from 'zod';

export const planSchema = z.enum(['free', 'premium']);
export const tourStatusSchema = z.enum(['pending', 'completed', 'dismissed']);

export const formCheckAllowanceSchema = z.object({
  unlimited: z.boolean(),
  limit: z.number().int().nonnegative().nullable(),
  used: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative().nullable(),
  period_started_at: z.string().nullable(),
  resets_at: z.string().nullable(),
});

export const agentAnswerAllowanceSchema = z.object({
  unlimited: z.boolean(),
  lifetime_limit: z.number().int().nonnegative().nullable(),
  used: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative().nullable(),
});

export const tourStateSchema = z.object({
  status: tourStatusSchema,
  updated_at: z.string().nullable(),
});

export const subscriptionSchema = z.object({
  plan: planSchema,
  is_premium: z.boolean(),
  premium_price_eur: z.string().min(1),
  billing_period_days: z.number().int().positive(),
  premium_started_at: z.string().nullable(),
  premium_period_ends_at: z.string().nullable(),
  cancel_at_period_end: z.boolean(),
  form_checks: formCheckAllowanceSchema,
  agent_answers: agentAnswerAllowanceSchema,
  tour: tourStateSchema,
  server_time: z.string(),
});

export const formCheckConsumeResponseSchema = z.object({
  recorded: z.boolean(),
  counted: z.boolean(),
  subscription: subscriptionSchema,
});

export type PlanTier = z.infer<typeof planSchema>;
export type TourStatus = z.infer<typeof tourStatusSchema>;
export type Subscription = z.infer<typeof subscriptionSchema>;
export type FormCheckConsumeResponse = z.infer<typeof formCheckConsumeResponseSchema>;
