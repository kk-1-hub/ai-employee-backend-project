import type { Server } from 'http';
import { nanoid } from 'nanoid';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpServer, shutdown } from '../../index';
import { seedCatalogFromMock } from '../agents/seed';

let server: Server;
let port: number;
let accessToken = '';
let agentId = '';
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

function waitMessage(ws: WebSocket): Promise<any> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('timed out waiting for ws message')), 5_000);
    ws.once('message', (data) => {
      clearTimeout(timeout);
      resolve(JSON.parse(String(data)));
    });
  });
}

beforeAll(async () => {
  server = createHttpServer();
  await new Promise<void>((resolve) => {
    server.listen(0, () => resolve());
  });
  port = (server.address() as { port: number }).port;
  const seeded = await seedCatalogFromMock();
  agentId = seeded.agentIds[0];

  const login = await request('/api/v1/auth/wechat/login', {
    method: 'POST',
    body: JSON.stringify({ code: `workspace-${nanoid(8)}` }),
  });
  accessToken = login.body.accessToken;

  const detail = await request(`/api/v1/agents/${agentId}`);
  const pricingId = detail.body.pricing[0].id;
  const order = await request('/api/v1/orders', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ agentId, pricingId, period: 1 }),
  });
  await request('/api/v1/payments/wechat/notify', {
    method: 'POST',
    body: JSON.stringify({
      orderId: order.body.order.id,
      transactionId: `tx-${nanoid(10)}`,
    }),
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

describe('workspace subscriptions and work logs', () => {
  it('lists subscriptions, exposes a subscription detail, and records work logs from interview traffic', async () => {
    const wsCreated = await request('/api/v1/interview/sessions', {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ agentId }),
    });
    const ws = new WebSocket(`ws://127.0.0.1:${port}${wsCreated.body.wsUrl}?token=${accessToken}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    ws.send(JSON.stringify({ type: 'user_message', content: '今天完成了什么工作？' }));
    await waitMessage(ws);
    let done: any;
    for (let i = 0; i < 10; i += 1) {
      const message = await waitMessage(ws);
      if (message.type === 'ai_done') {
        done = message;
        break;
      }
    }
    expect(done.type).toBe('ai_done');
    ws.close();

    const subscriptions = await request('/api/v1/me/subscriptions', {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(subscriptions.res.status).toBe(200);
    expect(subscriptions.body.items.some((item: { subscriptionId: string }) => item.subscriptionId === subscriptionId)).toBe(true);

    const detail = await request(`/api/v1/me/subscriptions/${subscriptionId}`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(detail.res.status).toBe(200);
    expect(detail.body.subscription.id).toBe(subscriptionId);

    const logs = await request(`/api/v1/me/subscriptions/${subscriptionId}/work-logs`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(logs.res.status).toBe(200);
    expect(logs.body.items.length).toBeGreaterThan(0);
  });
});
