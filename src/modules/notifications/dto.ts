import { z } from 'zod';

export const subscribeGrantBodySchema = z.object({
  templateId: z.string().min(1).max(120),
  count: z.number().int().positive(),
});

export type SubscribeGrantBody = z.infer<typeof subscribeGrantBodySchema>;
