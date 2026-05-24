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
    body: JSON.stringify({ code: `interview-${nanoid(8)}` }),
  });
  accessToken = login.body.accessToken;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('interview websocket', () => {
  it('creates a session, streams provider chunks, and stores messages', async () => {
    const created = await request('/api/v1/interview/sessions', {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ agentId }),
    });
    expect(created.res.status).toBe(200);
    expect(created.body.sessionId).toBeTruthy();
    expect(created.body.wsUrl).toContain(`/api/v1/interview/sessions/${created.body.sessionId}/ws`);

    const ws = new WebSocket(`ws://127.0.0.1:${port}${created.body.wsUrl}?token=${accessToken}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    ws.send(JSON.stringify({ type: 'ping' }));
    expect(await waitMessage(ws)).toEqual({ type: 'pong' });

    ws.send(JSON.stringify({ type: 'user_message', content: '介绍一下你的能力' }));
    const chunk = await waitMessage(ws);
    expect(chunk.type).toBe('ai_chunk');
    expect(chunk.delta.length).toBeGreaterThan(0);

    let done: any;
    for (let i = 0; i < 10; i += 1) {
      const message = await waitMessage(ws);
      if (message.type === 'ai_done') {
        done = message;
        break;
      }
    }
    expect(done.type).toBe('ai_done');
    expect(done.messageId).toBeTruthy();
    ws.close();

    const history = await request(`/api/v1/interview/sessions/${created.body.sessionId}/messages`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(history.res.status).toBe(200);
    expect(history.body.items.map((item: { role: string }) => item.role)).toEqual(['user', 'ai']);
  });
});
