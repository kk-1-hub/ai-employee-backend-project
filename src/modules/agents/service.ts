import { AppError } from '../../shared/errors';
import { loadCatalogMock } from './seed';
import { getAgentDetail, listAgentReviews, listAgents, type AgentListFilters } from './repository';

export async function getDiscoverHome() {
  const mock = await loadCatalogMock();
  const { items: featuredAgents } = await listAgents({ sort: 'recommend' });
  return {
    banners: mock.homeBanners,
    categories: mock.categories,
    solutions: mock.solutions,
    featuredAgents: featuredAgents.slice(0, 4),
    topDevelopers: featuredAgents.slice(0, 4).map((item) => ({
      id: item.id,
      name: item.developerName,
      level: item.developerLevel,
      aiCount: item.ratingCount,
      companyCount: item.hireCount,
    })),
  };
}

export async function queryAgents(filters: AgentListFilters, page: number, pageSize: number) {
  const { items, total } = await listAgents(filters);
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total,
    page,
    page_size: pageSize,
  };
}

export async function readAgentDetail(agentId: string) {
  const agent = await getAgentDetail(agentId);
  if (!agent) {
    throw new AppError('AGENT_NOT_FOUND', 404, 'Agent not found');
  }
  return {
    agent,
    pricing: agent.pricing,
    reviews: agent.reviews,
  };
}

export async function readAgentReviews(agentId: string, page: number, pageSize: number) {
  const agent = await getAgentDetail(agentId);
  if (!agent) throw new AppError('AGENT_NOT_FOUND', 404, 'Agent not found');
  const items = await listAgentReviews(agentId);
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    page_size: pageSize,
  };
}
