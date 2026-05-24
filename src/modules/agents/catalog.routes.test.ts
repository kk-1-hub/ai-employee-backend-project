import type { Server } from 'http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, shutdown } from '../../index';
import { seedCatalogFromMock } from './seed';

let server: Server;
let port: number;
let seededAgentId = '';

async function request(path: string) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  const body = await res.json();
  return { res, body };
}

beforeAll(async () => {
  const app = buildApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  port = (server.address() as { port: number }).port;
  const seeded = await seedCatalogFromMock();
  seededAgentId = seeded.agentIds[0];
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('agents catalog routes', () => {
  it('returns discover home data with seeded agents', async () => {
    const r = await request('/api/v1/discover/home');
    expect(r.res.status).toBe(200);
    expect(r.body.categories).toContain('电商客服');
    expect(r.body.featuredAgents.length).toBeGreaterThan(0);
  });

  it('filters, sorts, and paginates the agent list', async () => {
    const r = await request('/api/v1/agents?category=电商&sort=price_asc&page=1&page_size=2');
    expect(r.res.status).toBe(200);
    expect(r.body.page).toBe(1);
    expect(r.body.page_size).toBe(2);
    expect(r.body.items.length).toBeLessThanOrEqual(2);
    expect(r.body.total).toBeGreaterThan(0);
  });

  it('returns agent detail with pricing and review previews', async () => {
    const r = await request(`/api/v1/agents/${seededAgentId}`);
    expect(r.res.status).toBe(200);
    expect(r.body.agent.id).toBe(seededAgentId);
    expect(r.body.pricing.length).toBeGreaterThan(0);
    expect(r.body.reviews.length).toBeGreaterThan(0);
  });
});
