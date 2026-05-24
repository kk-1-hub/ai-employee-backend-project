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
    body: JSON.stringify({ code: `notification-${nanoid(8)}` }),
  });
  accessToken = login.body.accessToken;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('notifications routes', () => {
  it('stores subscribe grants, creates payment inbox messages, and marks them read', async () => {
    const auth = { authorization: `Bearer ${accessToken}` };

    const grant = await request('/api/v1/notifications/subscribe-grant', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ templateId: 'tmpl-order-paid', count: 2 }),
    });
    expect(grant.res.status).toBe(200);
    expect(grant.body.grant.templateId).toBe('tmpl-order-paid');

    const order = await request('/api/v1/orders', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ agentId, pricingId, period: 1 }),
    });
    await request('/api/v1/payments/wechat/notify', {
      method: 'POST',
      body: JSON.stringify({ orderId: order.body.order.id, transactionId: `tx-${nanoid(10)}` }),
    });

    const inbox = await request('/api/v1/notifications/inbox', { headers: auth });
    expect(inbox.res.status).toBe(200);
    expect(inbox.body.items.some((item: { type: string; readAt: string | null }) => item.type === 'order_paid' && item.readAt === null)).toBe(true);

    const notification = inbox.body.items.find((item: { type: string }) => item.type === 'order_paid');
    const read = await request(`/api/v1/notifications/${notification.id}/read`, {
      method: 'PUT',
      headers: auth,
    });
    expect(read.res.status).toBe(200);
    expect(read.body.notification.readAt).toBeTruthy();

    const readAll = await request('/api/v1/notifications/read-all', {
      method: 'PUT',
      headers: auth,
    });
    expect(readAll.res.status).toBe(200);
    expect(readAll.body.status).toBe('ok');
  });
});
