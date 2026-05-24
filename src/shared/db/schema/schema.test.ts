import { getTableName } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import * as schema from './index';

describe('database schema', () => {
  it('exports the 16 architecture tables', () => {
    const tables = [
      schema.accounts,
      schema.userProfiles,
      schema.developerProfiles,
      schema.agents,
      schema.agentPricing,
      schema.agentProviderBindings,
      schema.reviews,
      schema.orders,
      schema.subscriptions,
      schema.interviewSessions,
      schema.interviewMessages,
      schema.workLogs,
      schema.revenueLedger,
      schema.withdrawalRequests,
      schema.notifications,
      schema.wechatSubscribeGrants,
    ].map((table) => getTableName(table));

    expect(tables).toEqual([
      'accounts',
      'user_profiles',
      'developer_profiles',
      'agents',
      'agent_pricing',
      'agent_provider_bindings',
      'reviews',
      'orders',
      'subscriptions',
      'interview_sessions',
      'interview_messages',
      'work_logs',
      'revenue_ledger',
      'withdrawal_requests',
      'notifications',
      'wechat_subscribe_grants',
    ]);
  });

  it('keeps provider and pricing enums aligned to the API design', () => {
    expect(schema.providerEnum.enumValues).toEqual(['coze', 'dify', 'openai', 'webhook']);
    expect(schema.pricingModeEnum.enumValues).toEqual([
      'monthly',
      'daily',
      'per_task',
      'base_plus',
      'commission_only',
    ]);
  });
});
