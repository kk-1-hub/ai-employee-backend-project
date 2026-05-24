import { z } from 'zod';

const pricingSchema = z.object({
  mode: z.enum(['monthly', 'daily', 'per_task', 'base_plus', 'commission_only']),
  basePrice: z.union([z.string(), z.number()]).transform(String),
  commissionRate: z.union([z.string(), z.number()]).transform(String).optional(),
  description: z.string().max(500).optional(),
  isDefault: z.boolean().optional(),
});

export const developerAgentBodySchema = z.object({
  name: z.string().min(1).max(80),
  shortName: z.string().max(40).optional(),
  category: z.string().max(40).optional(),
  level: z.enum(['junior', 'senior', 'expert']).optional(),
  description: z.string().max(2000).optional(),
  skills: z.array(z.string().max(40)).optional(),
  capabilities: z.array(z.object({ label: z.string().max(40), value: z.string().max(120) })).optional(),
  canDo: z.array(z.string().max(120)).optional(),
  cannotDo: z.array(z.string().max(120)).optional(),
  platforms: z.array(z.string().max(40)).optional(),
  pricing: z.array(pricingSchema).min(1).optional(),
});

export const providerBindingBodySchema = z.object({
  provider: z.enum(['coze', 'dify', 'openai', 'webhook']),
  config: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().optional(),
});

export const withdrawalBodySchema = z.object({
  amount: z.union([z.string(), z.number()]).transform(String),
});

export const reviewBodySchema = z.object({
  decision: z.enum(['approve', 'reject']),
  auditNote: z.string().max(1000).optional(),
});

export type DeveloperAgentBody = z.infer<typeof developerAgentBodySchema>;
export type ProviderBindingBody = z.infer<typeof providerBindingBodySchema>;
export type WithdrawalBody = z.infer<typeof withdrawalBodySchema>;
export type ReviewBody = z.infer<typeof reviewBodySchema>;
