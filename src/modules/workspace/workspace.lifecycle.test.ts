import type { Server } from 'http';
import { nanoid } from 'nanoid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, shutdown } from '../../index';
import { seedCatalogFromMock } from '../agents/seed';

let server: Server;
let port: number;
let accessToken = '';
let agentId = '';
let pricingId = '';
let subscriptionId = '';

async function request(path: string, init?: RequestInit) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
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
  agentId = seeded.agentIds[0];
  const detail = await request(`/api/v1/agents/${agentId}`);
  pricingId = detail.body.pricing[0].id;

  const login = await request('/api/v1/auth/wechat/login', {
    method: 'POST',
    body: JSON.stringify({ code: `workspace-lifecycle-${nanoid(8)}` }),
  });
  accessToken = login.body.accessToken;

  const order = await request('/api/v1/orders', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ agentId, pricingId, period: 1 }),
  });
  await request('/api/v1/payments/wechat/notify', {
    method: 'POST',
    body: JSON.stringify({ orderId: order.body.order.id, transactionId: `tx-${nanoid(10)}` }),
  });

  const subscriptions = await request('/api/v1/me/subscriptions', {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  subscriptionId = subscriptions.body.items[0].subscriptionId;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('subscription lifecycle and reviews', () => {
  it('renews, cancels, reviews a subscription, and exposes agent reviews', async () => {
    const auth = { authorization: `Bearer ${accessToken}` };

    const renewal = await request(`/api/v1/me/subscriptions/${subscriptionId}/renew`, {
      method: 'POST',
      headers: auth,
    });
    expect(renewal.res.status).toBe(200);
    expect(renewal.body.order.status).toBe('pending_payment');
    expect(renewal.body.order.agentId).toBe(agentId);

    const cancelled = await request(`/api/v1/me/subscriptions/${subscriptionId}/cancel`, {
      method: 'POST',
      headers: auth,
    });
    expect(cancelled.res.status).toBe(200);
    expect(cancelled.body.subscription.status).toBe('cancelled');

    const review = await request(`/api/v1/me/subscriptions/${subscriptionId}/reviews`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ rating: 5, content: '服务稳定，候选人沟通记录清晰。' }),
    });
    expect(review.res.status).toBe(200);
    expect(review.body.review.rating).toBe(5);

    const reviews = await request(`/api/v1/agents/${agentId}/reviews`);
    expect(reviews.res.status).toBe(200);
    expect(reviews.body.items.some((item: { id: string }) => item.id === review.body.review.id)).toBe(true);
  });
});
