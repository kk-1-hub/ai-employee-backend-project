import type { Server } from 'http';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../../shared/db/client';
import { revenueLedger, subscriptions } from '../../shared/db/schema';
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
    body: JSON.stringify({ code: `order-${nanoid(8)}` }),
  });
  accessToken = login.body.accessToken;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('orders and dev WeChat payment', () => {
  it('creates an order, returns dev payment params, and handles payment notify idempotently', async () => {
    const auth = { authorization: `Bearer ${accessToken}` };
    const created = await request('/api/v1/orders', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ agentId, pricingId, period: 1 }),
    });
    expect(created.res.status).toBe(200);
    expect(created.body.order.status).toBe('pending_payment');
    expect(Number(created.body.order.amount)).toBeGreaterThan(0);

    const pay = await request(`/api/v1/orders/${created.body.order.id}/pay/wechat`, {
      method: 'POST',
      headers: auth,
    });
    expect(pay.res.status).toBe(200);
    expect(pay.body.package).toContain('prepay_id=');
    expect(pay.body.signType).toBeTruthy();

    const transactionId = `tx-${nanoid(10)}`;
    const notified = await request('/api/v1/payments/wechat/notify', {
      method: 'POST',
      body: JSON.stringify({ orderId: created.body.order.id, transactionId }),
    });
    expect(notified.res.status).toBe(200);
    expect(notified.body.status).toBe('ok');
    expect(notified.body.order.status).toBe('paid');

    const repeated = await request('/api/v1/payments/wechat/notify', {
      method: 'POST',
      body: JSON.stringify({ orderId: created.body.order.id, transactionId }),
    });
    expect(repeated.res.status).toBe(200);
    expect(repeated.body.status).toBe('ok');

    const createdSubscriptions = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orderId, created.body.order.id));
    expect(createdSubscriptions).toHaveLength(1);

    const ledgerRows = await db
      .select()
      .from(revenueLedger)
      .where(eq(revenueLedger.orderId, created.body.order.id));
    expect(ledgerRows).toHaveLength(1);

    const orders = await request('/api/v1/orders', { headers: auth });
    expect(orders.body.items.some((item: { id: string; status: string }) => item.id === created.body.order.id && item.status === 'paid')).toBe(true);
  });
});
