import { z } from 'zod';

export const createOrderBodySchema = z.object({
  agentId: z.string().min(1),
  pricingId: z.string().min(1),
  period: z.number().int().positive().default(1),
});

export type CreateOrderBody = z.infer<typeof createOrderBodySchema>;
