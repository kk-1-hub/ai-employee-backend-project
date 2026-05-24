import { z } from 'zod';

export const wechatLoginBodySchema = z.object({
  code: z.string().min(1),
  encryptedData: z.string().optional(),
  iv: z.string().optional(),
});

export const refreshBodySchema = z.object({
  refreshToken: z.string().min(1),
});

export const logoutBodySchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export type WechatLoginBody = z.infer<typeof wechatLoginBodySchema>;
export type RefreshBody = z.infer<typeof refreshBodySchema>;
export type LogoutBody = z.infer<typeof logoutBodySchema>;
