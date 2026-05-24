import { z } from 'zod';

export const profileBodySchema = z.object({
  companyName: z.string().min(1).optional(),
  badge: z.string().min(1).optional(),
  certified: z.boolean().optional(),
});

export const becomeDeveloperBodySchema = z.object({
  studioName: z.string().min(1),
});

export type ProfileBody = z.infer<typeof profileBodySchema>;
export type BecomeDeveloperBody = z.infer<typeof becomeDeveloperBodySchema>;
