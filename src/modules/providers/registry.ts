import type { ProviderClient } from './core';
import { DevProviderClient } from './dev';
import { db } from '../../shared/db/client';
import { agentProviderBindings } from '../../shared/db/schema';
import { eq } from 'drizzle-orm';
import { createCozeProvider } from './coze';
import { createDifyProvider } from './dify';
import { createOpenAIProvider } from './openai';
import { createWebhookProvider } from './webhook';
import { WorkbuddyProviderClient } from './workbuddy';

const devProvider = new DevProviderClient();
const workbuddyProvider = new WorkbuddyProviderClient();
const workbuddyAgentIds = new Set((process.env.WORKBUDDY_AGENT_IDS ?? '1').split(',').map((item) => item.trim()).filter(Boolean));

export function isWorkbuddyAgent(agentId: string): boolean {
  return workbuddyAgentIds.has(agentId);
}

export async function providerForAgent(_agentId: string): Promise<ProviderClient> {
  if (isWorkbuddyAgent(_agentId)) return workbuddyProvider;

  const [binding] = await db
    .select()
    .from(agentProviderBindings)
    .where(eq(agentProviderBindings.agentId, _agentId))
    .limit(1);

  if (!binding || !binding.enabled) return devProvider;
  if (binding.provider === 'coze') return createCozeProvider(binding.config);
  if (binding.provider === 'dify') return createDifyProvider(binding.config);
  if (binding.provider === 'openai') return createOpenAIProvider(binding.config);
  if (binding.provider === 'webhook') return createWebhookProvider(binding.config);
  return devProvider;
}
