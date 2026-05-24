import { AppError } from '../../shared/errors';
import { encryptProviderConfig, maskProviderConfig } from '../../shared/crypto/provider-config';
import type { DeveloperAgentBody, ProviderBindingBody, ReviewBody, WithdrawalBody } from './dto';
import {
  createDeveloperAgent,
  createWithdrawalRequest,
  findAgent,
  findDeveloperAgent,
  findDeveloperProfile,
  getProviderBinding,
  listDeveloperAgents,
  listDeveloperRevenue,
  listDeveloperSubscriptions,
  setAgentStatus,
  updateDeveloperAgent,
  updateDeveloperReview,
  upsertProviderBinding,
} from './repository';
import { providerForAgent } from '../providers/registry';

async function requireDeveloper(accountId: string) {
  const profile = await findDeveloperProfile(accountId);
  if (!profile) throw new AppError('DEVELOPER_REQUIRED', 403, 'Developer profile is required');
  return profile;
}

async function requireApprovedDeveloper(accountId: string) {
  const profile = await requireDeveloper(accountId);
  if (profile.status !== 'approved') throw new AppError('DEVELOPER_NOT_APPROVED', 403, 'Developer is not approved');
  return profile;
}

function assertAgent(agent: unknown) {
  if (!agent) throw new AppError('DEVELOPER_AGENT_NOT_FOUND', 404, 'Developer agent not found');
}

function moneySum(rows: Array<{ net: string; status: string; createdAt: Date }>, predicate: (row: { status: string; createdAt: Date }) => boolean) {
  return rows
    .filter(predicate)
    .reduce((sum, row) => sum + Number(row.net), 0)
    .toFixed(2);
}

export async function getDeveloperDashboard(accountId: string) {
  const profile = await requireDeveloper(accountId);
  const [agentRows, revenueRows] = await Promise.all([listDeveloperAgents(accountId), listDeveloperRevenue(accountId)]);
  const subscriptions = await listDeveloperSubscriptions(agentRows.map((agent) => agent.id));
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  return {
    profile,
    stats: {
      aiCount: agentRows.filter((agent) => agent.status === 'online').length,
      subscriberCount: subscriptions.length,
      monthIncome: moneySum(revenueRows, (row) => row.createdAt >= monthStart),
      pendingIncome: moneySum(revenueRows, (row) => row.status === 'pending'),
    },
    agents: agentRows.map((agent) => ({
      id: agent.id,
      name: agent.name,
      status: agent.status,
      subscribers: subscriptions.filter((subscription) => subscription.agentId === agent.id).length,
      income: moneySum(revenueRows.filter((row) => row.agentId === agent.id), () => true),
    })),
  };
}

export async function listMyDeveloperAgents(accountId: string) {
  await requireDeveloper(accountId);
  return { items: await listDeveloperAgents(accountId) };
}

export async function createMyDeveloperAgent(accountId: string, input: DeveloperAgentBody) {
  await requireApprovedDeveloper(accountId);
  return { agent: await createDeveloperAgent(accountId, input) };
}

export async function updateMyDeveloperAgent(accountId: string, agentId: string, input: DeveloperAgentBody) {
  await requireApprovedDeveloper(accountId);
  assertAgent(await findDeveloperAgent(accountId, agentId));
  return { agent: await updateDeveloperAgent(agentId, input) };
}

export async function submitMyDeveloperAgent(accountId: string, agentId: string) {
  await requireApprovedDeveloper(accountId);
  assertAgent(await findDeveloperAgent(accountId, agentId));
  return { agent: await setAgentStatus(agentId, { status: 'pending_review' }) };
}

export async function offlineMyDeveloperAgent(accountId: string, agentId: string) {
  await requireApprovedDeveloper(accountId);
  assertAgent(await findDeveloperAgent(accountId, agentId));
  return { agent: await setAgentStatus(agentId, { status: 'offline' }) };
}

export async function getMyProviderBinding(accountId: string, agentId: string) {
  assertAgent(await findDeveloperAgent(accountId, agentId));
  const binding = await getProviderBinding(agentId);
  return { binding: binding ? { ...binding, config: maskProviderConfig(binding.config) } : null };
}

export async function updateMyProviderBinding(accountId: string, agentId: string, input: ProviderBindingBody) {
  assertAgent(await findDeveloperAgent(accountId, agentId));
  const binding = await upsertProviderBinding(agentId, {
    ...input,
    config: encryptProviderConfig(input.config),
  });
  return { binding: { ...binding, config: maskProviderConfig(binding.config) } };
}

export async function testMyProviderBinding(accountId: string, agentId: string) {
  assertAgent(await findDeveloperAgent(accountId, agentId));
  const binding = await getProviderBinding(agentId);
  if (!binding) throw new AppError('PROVIDER_BINDING_NOT_FOUND', 404, 'Provider binding not found');
  const provider = await providerForAgent(agentId);
  return { ok: true, provider: binding.provider, enabled: binding.enabled, health: await provider.health() };
}

export async function listMyRevenue(accountId: string) {
  await requireDeveloper(accountId);
  return { items: await listDeveloperRevenue(accountId) };
}

export async function createMyWithdrawal(accountId: string, input: WithdrawalBody) {
  await requireDeveloper(accountId);
  return { withdrawal: await createWithdrawalRequest(accountId, input) };
}

export async function reviewDeveloper(accountId: string, input: ReviewBody) {
  const developer = await updateDeveloperReview(accountId, {
    status: input.decision === 'approve' ? 'approved' : 'rejected',
    auditNote: input.auditNote,
  });
  if (!developer) throw new AppError('DEVELOPER_NOT_FOUND', 404, 'Developer not found');
  return { developer };
}

export async function reviewAgent(agentId: string, input: ReviewBody) {
  const agent = await findAgent(agentId);
  if (!agent) throw new AppError('AGENT_NOT_FOUND', 404, 'Agent not found');
  if (agent.status !== 'pending_review' && input.decision === 'approve') {
    throw new AppError('AGENT_REVIEW_INVALID_STATUS', 409, 'Agent is not pending review');
  }
  const updated = await setAgentStatus(agentId, {
    status: input.decision === 'approve' ? 'online' : 'draft',
    publishedAt: input.decision === 'approve' ? new Date() : null,
  });
  return { agent: updated };
}
