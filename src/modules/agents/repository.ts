import { and, eq, gte, lte } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import {
  agentPricing,
  agents,
  developerProfiles,
  reviews,
  accounts,
  userProfiles,
} from '../../shared/db/schema';

export interface AgentListFilters {
  category?: string;
  level?: string;
  devLevel?: string;
  mode?: string;
  priceMin?: number;
  priceMax?: number;
  sort?: 'recommend' | 'rating' | 'sales' | 'price_asc' | 'price_desc';
}

export interface AgentCard {
  id: string;
  name: string;
  shortName: string | null;
  category: string | null;
  level: string;
  description: string | null;
  certBadge: boolean;
  rating: string;
  ratingCount: number;
  hireCount: number;
  developerName: string | null;
  developerLevel: string | null;
  pricing: Array<{
    id: string;
    mode: string;
    basePrice: string;
    description: string | null;
    isDefault: boolean;
  }>;
}

export interface AgentDetail extends AgentCard {
  capabilities: Array<{ label: string; value: string }>;
  canDo: string[];
  cannotDo: string[];
  platforms: string[];
  skills: string[];
  reviews: Array<{
    id: string;
    rating: number;
    content: string | null;
    daysUsed: number | null;
    createdAt: Date;
    userName: string | null;
    userCompany: string | null;
  }>;
}

async function loadDeveloperMap() {
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.nickname,
      level: developerProfiles.level,
    })
    .from(developerProfiles)
    .innerJoin(accounts, eq(accounts.id, developerProfiles.accountId));
  return new Map(rows.map((row) => [row.id, row]));
}

async function loadPricingMap() {
  const rows = await db.select().from(agentPricing);
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = grouped.get(row.agentId) ?? [];
    list.push(row);
    grouped.set(row.agentId, list);
  }
  return grouped;
}

async function loadReviewMap() {
  const rows = await db
    .select({
      id: reviews.id,
      agentId: reviews.agentId,
      rating: reviews.rating,
      content: reviews.content,
      daysUsed: reviews.daysUsed,
      createdAt: reviews.createdAt,
      userName: accounts.nickname,
      userCompany: userProfiles.companyName,
    })
    .from(reviews)
    .leftJoin(accounts, eq(accounts.id, reviews.userId))
    .leftJoin(userProfiles, eq(userProfiles.accountId, reviews.userId));

  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = grouped.get(row.agentId) ?? [];
    list.push(row);
    grouped.set(row.agentId, list);
  }
  return grouped;
}

export async function listAgents(filters: AgentListFilters): Promise<{ items: AgentCard[]; total: number }> {
  const [agentRows, developerMap, pricingMap] = await Promise.all([
    db.select().from(agents).where(eq(agents.status, 'online')),
    loadDeveloperMap(),
    loadPricingMap(),
  ]);

  let items = agentRows.map((agent) => {
    const developer = developerMap.get(agent.developerId);
    const pricing = pricingMap.get(agent.id) ?? [];
    return {
      id: agent.id,
      name: agent.name,
      shortName: agent.shortName,
      category: agent.category,
      level: agent.level,
      description: agent.description,
      certBadge: agent.certBadge,
      rating: String(agent.rating),
      ratingCount: agent.ratingCount,
      hireCount: agent.hireCount,
      developerName: developer?.name ?? null,
      developerLevel: developer?.level ?? null,
      pricing: pricing.map((row) => ({
        id: row.id,
        mode: row.mode,
        basePrice: String(row.basePrice),
        description: row.description,
        isDefault: row.isDefault,
      })),
    };
  });

  if (filters.category) items = items.filter((item) => item.category === filters.category);
  if (filters.level) items = items.filter((item) => item.level === filters.level);
  if (filters.devLevel) items = items.filter((item) => item.developerLevel === filters.devLevel);
  if (filters.mode) items = items.filter((item) => item.pricing.some((price) => price.mode === filters.mode));
  if (filters.priceMin !== undefined) {
    items = items.filter((item) =>
      item.pricing.some((price) => Number(price.basePrice) >= (filters.priceMin ?? 0)),
    );
  }
  if (filters.priceMax !== undefined) {
    items = items.filter((item) =>
      item.pricing.some((price) => Number(price.basePrice) <= (filters.priceMax ?? Number.MAX_SAFE_INTEGER)),
    );
  }

  const sorter = filters.sort ?? 'recommend';
  items.sort((a, b) => {
    if (sorter === 'rating') return Number(b.rating) - Number(a.rating);
    if (sorter === 'sales') return b.hireCount - a.hireCount;
    if (sorter === 'price_asc') return Math.min(...a.pricing.map((p) => Number(p.basePrice))) -
      Math.min(...b.pricing.map((p) => Number(p.basePrice)));
    if (sorter === 'price_desc') return Math.max(...b.pricing.map((p) => Number(p.basePrice))) -
      Math.max(...a.pricing.map((p) => Number(p.basePrice)));
    return b.hireCount - a.hireCount;
  });

  return { items, total: items.length };
}

export async function getAgentDetail(agentId: string): Promise<AgentDetail | undefined> {
  const [agent] = await db.select().from(agents).where(eq(agents.id, agentId)).limit(1);
  if (!agent) return undefined;
  if (agent.status !== 'online') return undefined;

  const [developerMap, pricingMap, reviewMap] = await Promise.all([
    loadDeveloperMap(),
    loadPricingMap(),
    loadReviewMap(),
  ]);
  const developer = developerMap.get(agent.developerId);
  const pricing = pricingMap.get(agent.id) ?? [];
  const agentReviews = reviewMap.get(agent.id) ?? [];

  return {
    id: agent.id,
    name: agent.name,
    shortName: agent.shortName,
    category: agent.category,
    level: agent.level,
    description: agent.description,
    certBadge: agent.certBadge,
    rating: String(agent.rating),
    ratingCount: agent.ratingCount,
    hireCount: agent.hireCount,
    developerName: developer?.name ?? null,
    developerLevel: developer?.level ?? null,
    pricing: pricing.map((row) => ({
      id: row.id,
      mode: row.mode,
      basePrice: String(row.basePrice),
      description: row.description,
      isDefault: row.isDefault,
    })),
    capabilities: agent.capabilities as Array<{ label: string; value: string }>,
    canDo: agent.canDo,
    cannotDo: agent.cannotDo,
    platforms: agent.platforms,
    skills: agent.skills,
    reviews: agentReviews.map((review) => ({
      id: review.id,
      rating: review.rating,
      content: review.content,
      daysUsed: review.daysUsed,
      createdAt: review.createdAt,
      userName: review.userName,
      userCompany: review.userCompany,
    })),
  };
}

export async function listAgentReviews(agentId: string) {
  return db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      content: reviews.content,
      daysUsed: reviews.daysUsed,
      createdAt: reviews.createdAt,
      userName: accounts.nickname,
      userCompany: userProfiles.companyName,
    })
    .from(reviews)
    .leftJoin(accounts, eq(accounts.id, reviews.userId))
    .leftJoin(userProfiles, eq(userProfiles.accountId, reviews.userId))
    .where(eq(reviews.agentId, agentId));
}
