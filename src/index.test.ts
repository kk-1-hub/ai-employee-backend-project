import type { Server } from 'http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, shutdown } from './index';

let server: Server;
let port: number;

beforeAll(async () => {
  const app = buildApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  port = (server.address() as { port: number }).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('bootstrap', () => {
  it('GET /api/v1/health/live returns 200', async () => {
    const r = await fetch(`http://127.0.0.1:${port}/api/v1/health/live`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ status: 'live' });
  });

  it('GET /api/v1/health/ready returns 200 with db and redis ok', async () => {
    const r = await fetch(`http://127.0.0.1:${port}/api/v1/health/ready`);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toMatchObject({ status: 'ready', db: 'ok', redis: 'ok' });
  });

  it('unknown route returns 404 envelope with traceId', async () => {
    const r = await fetch(`http://127.0.0.1:${port}/api/v1/no-such`);
    expect(r.status).toBe(404);
    const body = await r.json();
    expect(body.code).toBe('NOT_FOUND');
    expect(body.traceId).toBeDefined();
  });
});
