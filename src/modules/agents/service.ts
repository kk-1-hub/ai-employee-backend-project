import { AppError } from '../../shared/errors';
import { loadCatalogMock } from './seed';
import { getAgentDetail, listAgentReviews, listAgents, type AgentListFilters } from './repository';

const DISCOVER_HOME_FALLBACK = {
  homeBanners: [
    {
      id: 'b1',
      title: '像招员工一样招 AI',
      subtitle: '电商客服、内容运营、招聘助理都能快速上岗',
      accent: '#165DFF',
    },
    {
      id: 'b2',
      title: '平台担保交付',
      subtitle: '支持 7 天无理由退款和能力不达标先行赔付',
      accent: '#0E42D2',
    },
    {
      id: 'b3',
      title: '开发者入驻扶持',
      subtitle: '优质 AI 员工可获得首页流量和持续订阅分成',
      accent: '#FF7D00',
    },
  ],
  categories: [
    '电商客服',
    '内容文案',
    '短视频剪辑',
    '招聘 HR',
    '销售跟进',
    '财税记账',
    '数据分析',
    '办公助理',
  ],
  solutions: [
    {
      id: 's1',
      name: '电商增长套装',
      count: 4,
      originalPrice: 626,
      packagePrice: 429,
      saving: '31%',
    },
    {
      id: 's2',
      name: '内容运营套装',
      count: 3,
      originalPrice: 277,
      packagePrice: 199,
      saving: '28%',
    },
    {
      id: 's3',
      name: '小微财税套装',
      count: 2,
      originalPrice: 598,
      packagePrice: 398,
      saving: '33%',
    },
  ],
};

export async function getDiscoverHome() {
  const mock = await loadCatalogMock().catch(() => DISCOVER_HOME_FALLBACK);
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
