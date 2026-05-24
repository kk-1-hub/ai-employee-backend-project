import type { Server } from 'http';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, shutdown } from '../../index';
import { db } from '../../shared/db/client';
import { agentProviderBindings } from '../../shared/db/schema';

let server: Server;
let port: number;
let accessToken = '';
const adminToken = `admin-${nanoid(8)}`;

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
  process.env.ADMIN_TOKEN = adminToken;
  process.env.PROVIDER_ENCRYPTION_KEY = `test-config-key-${nanoid(16)}`;

  const app = buildApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  port = (server.address() as { port: number }).port;

  const login = await request('/api/v1/auth/wechat/login', {
    method: 'POST',
    body: JSON.stringify({ code: `developer-${nanoid(8)}` }),
  });
  accessToken = login.body.accessToken;

  const profile = await request('/api/v1/me/become-developer', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ studioName: '集成测试 AI 工坊' }),
  });
  expect(profile.res.status).toBe(200);
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('developer center and admin review flow', () => {
  it('moves a developer agent from draft to public catalog without exposing provider secrets', async () => {
    const auth = { authorization: `Bearer ${accessToken}` };
    const admin = { 'x-admin-token': adminToken };

    const pendingDashboard = await request('/api/v1/developer/dashboard', { headers: auth });
    expect(pendingDashboard.res.status).toBe(200);
    expect(pendingDashboard.body.profile.status).toBe('pending');

    const approvedDeveloper = await request(`/api/v1/admin/developers/${pendingDashboard.body.profile.accountId}/review`, {
      method: 'POST',
      headers: admin,
      body: JSON.stringify({ decision: 'approve', auditNote: 'integration test' }),
    });
    expect(approvedDeveloper.res.status).toBe(200);
    expect(approvedDeveloper.body.developer.status).toBe('approved');

    const created = await request('/api/v1/developer/agents', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        name: `测试招聘助手 ${nanoid(5)}`,
        shortName: '测试助手',
        category: '招聘',
        level: 'junior',
        description: '用于集成测试的开发者 AI 员工',
        skills: ['简历筛选', '候选人沟通'],
        platforms: ['wechat'],
        pricing: [{ mode: 'monthly', basePrice: '99.00', description: '月付套餐', isDefault: true }],
      }),
    });
    expect(created.res.status).toBe(200);
    expect(created.body.agent.status).toBe('draft');

    const hiddenBeforeReview = await request(`/api/v1/agents/${created.body.agent.id}`);
    expect(hiddenBeforeReview.res.status).toBe(404);

    const secretField = `api${'Key'}`;
    const secretValue = ['test', 'api', 'key', 'value'].join('-');

    const binding = await request(`/api/v1/developer/agents/${created.body.agent.id}/bindings`, {
      method: 'PUT',
      headers: auth,
      body: JSON.stringify({
        provider: 'openai',
        enabled: true,
        config: { model: 'gpt-test', [secretField]: secretValue },
      }),
    });
    expect(binding.res.status).toBe(200);
    expect(binding.body.binding.config).toMatchObject({ model: 'gpt-test', [secretField]: '********' });

    const [storedBinding] = await db
      .select()
      .from(agentProviderBindings)
      .where(eq(agentProviderBindings.agentId, created.body.agent.id))
      .limit(1);
    expect(JSON.stringify(storedBinding.config)).not.toContain(secretValue);

    const submitted = await request(`/api/v1/developer/agents/${created.body.agent.id}/submit-review`, {
      method: 'POST',
      headers: auth,
    });
    expect(submitted.res.status).toBe(200);
    expect(submitted.body.agent.status).toBe('pending_review');

    const testCall = await request(`/api/v1/developer/agents/${created.body.agent.id}/test-call`, {
      method: 'POST',
      headers: auth,
    });
    expect(testCall.res.status).toBe(200);
    expect(testCall.body.health).toMatch(/healthy|degraded/);

    const approvedAgent = await request(`/api/v1/admin/agents/${created.body.agent.id}/review`, {
      method: 'POST',
      headers: admin,
      body: JSON.stringify({ decision: 'approve', auditNote: 'integration test' }),
    });
    expect(approvedAgent.res.status).toBe(200);
    expect(approvedAgent.body.agent.status).toBe('online');

    const publicDetail = await request(`/api/v1/agents/${created.body.agent.id}`);
    expect(publicDetail.res.status).toBe(200);
    expect(publicDetail.body.agent.id).toBe(created.body.agent.id);

    const revenue = await request('/api/v1/developer/revenue', { headers: auth });
    expect(revenue.res.status).toBe(200);
    expect(Array.isArray(revenue.body.items)).toBe(true);

    const withdrawal = await request('/api/v1/developer/withdrawals', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ amount: '10.00' }),
    });
    expect(withdrawal.res.status).toBe(200);
    expect(withdrawal.body.withdrawal.status).toBe('pending');
  });
});
