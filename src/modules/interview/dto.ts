import { z } from 'zod';

export const createInterviewSessionBodySchema = z.object({
  agentId: z.string().min(1),
});

export type CreateInterviewSessionBody = z.infer<typeof createInterviewSessionBodySchema>;
