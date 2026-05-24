import { z } from 'zod';

export const presignUploadBodySchema = z.object({
  scope: z.enum(['avatars', 'agent-assets', 'developer-assets']).default('developer-assets'),
  fileName: z.string().min(1).max(180),
  contentType: z.string().min(1).max(120),
});

export type PresignUploadBody = z.infer<typeof presignUploadBodySchema>;
