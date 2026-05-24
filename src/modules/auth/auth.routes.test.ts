import type { Server } from 'http';
import { nanoid } from 'nanoid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, shutdown } from '../../index';

let server: Server;
let port: number;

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
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('auth routes', () => {
  it('logs in with a WeChat code, refreshes tokens, and exposes current account state', async () => {
    const code = `vitest-${nanoid(8)}`;
    const login = await request('/api/v1/auth/wechat/login', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });

    expect(login.res.status).toBe(200);
    expect(login.body.isNewUser).toBe(true);
    expect(login.body.account.openId).toBe(`dev_${code}`);
    expect(typeof login.body.accessToken).toBe('string');
    expect(typeof login.body.refreshToken).toBe('string');

    const authHeader = { authorization: `Bearer ${login.body.accessToken}` };
    const me = await request('/api/v1/me', { headers: authHeader });
    expect(me.res.status).toBe(200);
    expect(me.body.account.id).toBe(login.body.account.id);
    expect(me.body.role).toBe('user');

    const refresh = await request('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: login.body.refreshToken }),
    });
    expect(refresh.res.status).toBe(200);
    expect(typeof refresh.body.accessToken).toBe('string');

    const profile = await request('/api/v1/me/profile', {
      method: 'PUT',
      headers: authHeader,
      body: JSON.stringify({ companyName: '测试科技有限公司', badge: '测试企业', certified: true }),
    });
    expect(profile.res.status).toBe(200);
    expect(profile.body.userProfile.companyName).toBe('测试科技有限公司');

    const developer = await request('/api/v1/me/become-developer', {
      method: 'POST',
      headers: authHeader,
      body: JSON.stringify({ studioName: '测试 AI 工作室' }),
    });
    expect(developer.res.status).toBe(200);
    expect(developer.body.developerProfile.status).toBe('pending');

    const meAfterDeveloper = await request('/api/v1/me', { headers: authHeader });
    expect(meAfterDeveloper.body.role).toBe('both');
  });

  it('rejects invalid login payloads with the shared error envelope', async () => {
    const invalid = await request('/api/v1/auth/wechat/login', {
      method: 'POST',
      body: JSON.stringify({ code: '' }),
    });

    expect(invalid.res.status).toBe(400);
    expect(invalid.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Invalid request body',
    });
    expect(typeof invalid.body.traceId).toBe('string');
  });
});
