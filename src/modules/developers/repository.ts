import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import {
  agentPricing,
  agentProviderBindings,
  agents,
  developerProfiles,
  revenueLedger,
  subscriptions,
  withdrawalRequests,
} from '../../shared/db/schema';
import type { DeveloperAgentBody, ProviderBindingBody, WithdrawalBody } from './dto';

export type DeveloperProfile = typeof developerProfiles.$inferSelect;
export type DeveloperAgent = typeof agents.$inferSelect;

export async function findDeveloperProfile(accountId: string) {
  const [profile] = await db.select().from(developerProfiles).where(eq(developerProfiles.accountId, accountId)).limit(1);
  return profile;
}

export async function updateDeveloperReview(
  accountId: string,
  input: { status: 'approved' | 'rejected'; auditNote?: string },
) {
  const [profile] = await db
    .update(developerProfiles)
    .set({
      status: input.status,
      level: input.status === 'approved' ? 'bronze' : 'pending',
      auditNote: input.auditNote,
      approvedAt: input.status === 'approved' ? new Date() : null,
    })
    .where(eq(developerProfiles.accountId, accountId))
    .returning();
  return profile;
}

export async function listDeveloperAgents(developerId: string) {
  const rows = await db.select().from(agents).where(eq(agents.developerId, developerId)).orderBy(desc(agents.createdAt));
  const agentIds = rows.map((row) => row.id);
  const prices = agentIds.length === 0
    ? []
    : await db.select().from(agentPricing).where(inArray(agentPricing.agentId, agentIds));
  const grouped = new Map<string, typeof prices>();
  for (const price of prices) {
    const list = grouped.get(price.agentId) ?? [];
    list.push(price);
    grouped.set(price.agentId, list);
  }
  return rows.map((agent) => ({
    ...agent,
    pricing: grouped.get(agent.id) ?? [],
  }));
}

export async function findDeveloperAgent(developerId: string, agentId: string) {
  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, agentId), eq(agents.developerId, developerId)))
    .limit(1);
  return agent;
}

async function replacePricing(agentId: string, pricing: NonNullable<DeveloperAgentBody['pricing']>) {
  await db.delete(agentPricing).where(eq(agentPricing.agentId, agentId));
  if (pricing.length === 0) return;
  await db.insert(agentPricing).values(
    pricing.map((item, index) => ({
      agentId,
      mode: item.mode,
      basePrice: item.basePrice,
      commissionRate: item.commissionRate,
      description: item.description,
      isDefault: item.isDefault ?? index === 0,
      sortOrder: index,
    })),
  );
}

export async function createDeveloperAgent(developerId: string, input: DeveloperAgentBody) {
  const [agent] = await db
    .insert(agents)
    .values({
      developerId,
      name: input.name,
      shortName: input.shortName,
      category: input.category,
      level: input.level ?? 'junior',
      description: input.description,
      skills: input.skills ?? [],
      capabilities: input.capabilities ?? [],
      canDo: input.canDo ?? [],
      cannotDo: input.cannotDo ?? [],
      platforms: input.platforms ?? [],
      status: 'draft',
    })
    .returning();
  if (input.pricing) await replacePricing(agent.id, input.pricing);
  return agent;
}

export async function updateDeveloperAgent(agentId: string, input: DeveloperAgentBody) {
  const [agent] = await db
    .update(agents)
    .set({
      name: input.name,
      shortName: input.shortName,
      category: input.category,
      level: input.level ?? 'junior',
      description: input.description,
      skills: input.skills ?? [],
      capabilities: input.capabilities ?? [],
      canDo: input.canDo ?? [],
      cannotDo: input.cannotDo ?? [],
      platforms: input.platforms ?? [],
      status: 'draft',
      updatedAt: new Date(),
    })
    .where(eq(agents.id, agentId))
    .returning();
  if (input.pricing) await replacePricing(agentId, input.pricing);
  return agent;
}

export async function setAgentStatus(
  agentId: string,
  input: { status: 'draft' | 'pending_review' | 'online' | 'offline'; publishedAt?: Date | null },
) {
  const [agent] = await db
    .update(agents)
    .set({ status: input.status, publishedAt: input.publishedAt, updatedAt: new Date() })
    .where(eq(agents.id, agentId))
    .returning();
  return agent;
}

export async function upsertProviderBinding(agentId: string, input: ProviderBindingBody & { config: Record<string, unknown> }) {
  const [binding] = await db
    .insert(agentProviderBindings)
    .values({
      agentId,
      provider: input.provider,
      config: input.config,
      enabled: input.enabled ?? true,
      healthStatus: 'unknown',
    })
    .onConflictDoUpdate({
      target: agentProviderBindings.agentId,
      set: {
        provider: input.provider,
        config: input.config,
        enabled: input.enabled ?? true,
        healthStatus: 'unknown',
      },
    })
    .returning();
  return binding;
}

export async function getProviderBinding(agentId: string) {
  const [binding] = await db
    .select()
    .from(agentProviderBindings)
    .where(eq(agentProviderBindings.agentId, agentId))
    .limit(1);
  return binding;
}

export async function listDeveloperRevenue(developerId: string) {
  return db
    .select()
    .from(revenueLedger)
    .where(eq(revenueLedger.developerId, developerId))
    .orderBy(desc(revenueLedger.createdAt));
}

export async function listDeveloperSubscriptions(agentIds: string[]) {
  if (agentIds.length === 0) return [];
  return db.select().from(subscriptions).where(inArray(subscriptions.agentId, agentIds));
}

export async function createWithdrawalRequest(developerId: string, input: WithdrawalBody) {
  const [withdrawal] = await db
    .insert(withdrawalRequests)
    .values({ developerId, amount: input.amount })
    .returning();
  return withdrawal;
}

export async function findAgent(agentId: string) {
  const [agent] = await db.select().from(agents).where(eq(agents.id, agentId)).limit(1);
  return agent;
}
