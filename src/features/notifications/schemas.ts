import { z } from 'zod/v4';

export const notificationSchema = z.object({
  id: z.number().int().positive(),
  actor_id: z.number().int().nullable(),
  actor_name: z.string().nullable(),
  kind: z.string(),
  target_id: z.number().int().positive(),
  created_at: z.string(),
  read_at: z.string().nullable(),
});
export const notificationListSchema = z.array(notificationSchema);
export const unreadCountSchema = z.number().int().nonnegative();
export type Notification = z.infer<typeof notificationSchema>;

export const pushPlatformSchema = z.enum(['android', 'ios']);
export const pushProviderSchema = z.enum(['fcm', 'expo', 'apns']);

export const pushDeviceResponseSchema = z.object({
  id: z.number().int().positive(),
  installation_id: z.string().min(8).max(64),
  platform: pushPlatformSchema,
  provider: pushProviderSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

export const pushDeviceListSchema = z.array(pushDeviceResponseSchema);

export const pushDeliverySummarySchema = z.object({
  attempted: z.number().int().nonnegative(),
  delivered: z.number().int().nonnegative(),
  invalid_removed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});

export type PushPlatform = z.infer<typeof pushPlatformSchema>;
export type PushProvider = z.infer<typeof pushProviderSchema>;
export type PushDeviceResponse = z.infer<typeof pushDeviceResponseSchema>;
export type PushDeliverySummary = z.infer<typeof pushDeliverySummarySchema>;

export type PushDeviceUpsertInput = {
  platform: PushPlatform;
  provider: PushProvider;
  push_token: string;
};
