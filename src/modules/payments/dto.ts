import { z } from 'zod';

const wechatNotifyResourceSchema = z.object({
  algorithm: z.string().optional(),
  ciphertext: z.string().min(1),
  nonce: z.string().min(1),
  associated_data: z.string().optional(),
});

export const wechatNotifyBodySchema = z.union([
  z.object({
    orderId: z.string().min(1),
    transactionId: z.string().min(1),
  }),
  z.object({
    resource: wechatNotifyResourceSchema,
  }).passthrough(),
]);

export type WechatNotifyBody =
  | {
      orderId: string;
      transactionId: string;
    }
  | {
      resource: z.infer<typeof wechatNotifyResourceSchema>;
    };
