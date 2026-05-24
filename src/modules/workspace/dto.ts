import { z } from 'zod';

export const subscriptionReviewBodySchema = z.object({
  rating: z.number().int().min(1).max(5),
  content: z.string().max(1000).optional(),
});

export type SubscriptionReviewBody = z.infer<typeof subscriptionReviewBodySchema>;
