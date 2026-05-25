import { eq } from 'drizzle-orm';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { db } from '../../shared/db/client';
import {
  accounts,
  agentPricing,
  agents,
  developerProfiles,
  reviews,
  userProfiles,
} from '../../shared/db/schema';

interface MockReview {
  name: string;
  company: string;
  days: number;
  rating: number;
  content: string;
  time: string;
}

interface MockAgent {
  id: string;
  name: string;
  shortName: string;
  category: string;
  level: string;
  developer: string;
  developerLevel: string;
  companies: number;
  rating: number;
  price: number;
  cert: boolean;
  skills: string[];
  billingModes: Array<{ id: string; name: string; price: string; desc: string }>;
  capabilities: Array<{ label: string; value: string }>;
  canDo: string[];
  cannotDo: string[];
  platforms: string[];
  description: string;
  reviews: MockReview[];
}

interface MockData {
  aiList: MockAgent[];
  categories: string[];
  homeBanners: unknown[];
  solutions: unknown[];
}

const levelMap: Record<string, 'junior' | 'senior' | 'expert'> = {
  高级: 'senior',
  专家: 'expert',
  初级: 'junior',
};

const developerLevelMap: Record<string, 'gold' | 'silver' | 'bronze' | 'pending'> = {
  金牌: 'gold',
  银牌: 'silver',
  铜牌: 'bronze',
  待审核: 'pending',
};

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function parsePrice(price: string): string {
  const match = price.match(/(\d+(?:\.\d+)?)/);
  return match?.[1] ?? '0';
}

async function loadMock(): Promise<MockData> {
  const candidates = [
    resolve(process.cwd(), '../miniprogram/data/mock.ts'),
    resolve(process.cwd(), '../ai-employee-frontend-project/data/mock.ts'),
  ];

  let lastError: unknown;
  for (const mockPath of candidates) {
    try {
      const mod = (await import(pathToFileURL(mockPath).href)) as unknown as MockData;
      return mod;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('mock.ts not found');
}

async function ensureDeveloper(name: string, levelText: string): Promise<string> {
  const accountId = `seed_dev_${slugify(name)}`;
  const level = developerLevelMap[levelText] ?? 'pending';
  await db
    .insert(accounts)
    .values({
      id: accountId,
      openId: accountId,
      nickname: name,
    })
    .onConflictDoUpdate({
      target: accounts.id,
      set: {
        nickname: name,
      },
    });

  await db
    .insert(developerProfiles)
    .values({
      accountId,
      studioName: name,
      level,
    })
    .onConflictDoUpdate({
      target: developerProfiles.accountId,
      set: {
        studioName: name,
        level,
      },
    });

  return accountId;
}

async function ensureReviewAccount(agentId: string, review: MockReview, index: number): Promise<string> {
  const accountId = `seed_user_${slugify(agentId)}_${index}`;
  await db
    .insert(accounts)
    .values({
      id: accountId,
      openId: accountId,
      nickname: review.name,
    })
    .onConflictDoUpdate({
      target: accounts.id,
      set: {
        nickname: review.name,
      },
    });

  await db
    .insert(userProfiles)
    .values({
      accountId,
      companyName: review.company,
      certified: false,
    })
    .onConflictDoUpdate({
      target: userProfiles.accountId,
      set: {
        companyName: review.company,
      },
    });

  return accountId;
}

export async function seedCatalogFromMock(): Promise<{ agentIds: string[] }> {
  const mock = await loadMock();
  const agentIds: string[] = [];

  for (const agent of mock.aiList) {
    const developerId = await ensureDeveloper(agent.developer, agent.developerLevel);
    const [savedAgent] = await db
      .insert(agents)
      .values({
        id: agent.id,
        developerId,
        name: agent.name,
        shortName: agent.shortName,
        category: agent.category,
        level: levelMap[agent.level] ?? 'junior',
        description: agent.description,
        certBadge: agent.cert,
        skills: agent.skills,
        capabilities: agent.capabilities,
        canDo: agent.canDo,
        cannotDo: agent.cannotDo,
        platforms: agent.platforms,
        status: 'online',
        rating: String(agent.rating),
        ratingCount: agent.reviews.length,
        hireCount: agent.companies,
      })
      .onConflictDoUpdate({
        target: agents.id,
        set: {
          developerId,
          name: agent.name,
          shortName: agent.shortName,
          category: agent.category,
          level: levelMap[agent.level] ?? 'junior',
          description: agent.description,
          certBadge: agent.cert,
          skills: agent.skills,
          capabilities: agent.capabilities,
          canDo: agent.canDo,
          cannotDo: agent.cannotDo,
          platforms: agent.platforms,
          status: 'online',
          rating: String(agent.rating),
          ratingCount: agent.reviews.length,
          hireCount: agent.companies,
        },
      })
      .returning();

    agentIds.push(savedAgent.id);

    for (const pricing of agent.billingModes) {
      await db
        .insert(agentPricing)
        .values({
          id: `seed_price_${agent.id}_${pricing.id}`,
          agentId: agent.id,
          mode: pricing.id === 'base' ? 'base_plus' : (pricing.id as 'monthly' | 'daily' | 'per_task'),
          basePrice: parsePrice(pricing.price),
          description: pricing.desc,
          isDefault: pricing.id === 'monthly',
          sortOrder: pricing.id === 'monthly' ? 0 : pricing.id === 'daily' ? 1 : 2,
        })
        .onConflictDoUpdate({
          target: agentPricing.id,
          set: {
            description: pricing.desc,
            basePrice: parsePrice(pricing.price),
          },
        });
    }

    for (const [reviewIndex, review] of agent.reviews.entries()) {
      const userId = await ensureReviewAccount(agent.id, review, reviewIndex);
      await db
        .insert(reviews)
        .values({
          id: `seed_review_${agent.id}_${reviewIndex}`,
          agentId: agent.id,
          userId,
          rating: review.rating,
          content: review.content,
          daysUsed: review.days,
        })
        .onConflictDoUpdate({
          target: reviews.id,
          set: {
            rating: review.rating,
            content: review.content,
            daysUsed: review.days,
          },
        });
    }
  }

  return { agentIds };
}

export async function loadCatalogMock() {
  return loadMock();
}
