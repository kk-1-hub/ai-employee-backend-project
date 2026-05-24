import type { Server } from 'http';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { nanoid } from 'nanoid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, shutdown } from '../../index';

let server: Server;
let port: number;
let accessToken = '';
let uploadDir = '';

async function request(pathname: string, init?: RequestInit) {
  const res = await fetch(`http://127.0.0.1:${port}${pathname}`, {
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
  uploadDir = mkdtempSync(path.join(tmpdir(), 'qianlipin-upload-'));
  process.env.STORAGE_LOCAL_DIR = uploadDir;
  process.env.STORAGE_PUBLIC_BASE_URL = '/uploads-test';

  const app = buildApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  port = (server.address() as { port: number }).port;

  const login = await request('/api/v1/auth/wechat/login', {
    method: 'POST',
    body: JSON.stringify({ code: `upload-${nanoid(8)}` }),
  });
  accessToken = login.body.accessToken;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await shutdown();
});

describe('uploads routes', () => {
  it('creates a local presigned upload, stores the object, and rejects token reuse', async () => {
    const presign = await request('/api/v1/uploads/presign', {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        scope: 'avatars',
        fileName: 'avatar.png',
        contentType: 'image/png',
      }),
    });

    expect(presign.res.status).toBe(200);
    expect(presign.body.method).toBe('PUT');
    expect(presign.body.publicUrl).toContain('/uploads-test/avatars/');

    const content = Buffer.from('fake-png');
    const uploaded = await fetch(`http://127.0.0.1:${port}${presign.body.uploadUrl}`, {
      method: 'PUT',
      headers: { 'content-type': 'image/png' },
      body: content,
    });
    expect(uploaded.status).toBe(200);
    const uploadedBody = await uploaded.json();
    expect(uploadedBody.publicUrl).toBe(presign.body.publicUrl);

    const filePath = path.join(uploadDir, presign.body.objectKey);
    expect(existsSync(filePath)).toBe(true);
    expect(readFileSync(filePath).toString()).toBe('fake-png');

    const reused = await fetch(`http://127.0.0.1:${port}${presign.body.uploadUrl}`, {
      method: 'PUT',
      headers: { 'content-type': 'image/png' },
      body: content,
    });
    expect(reused.status).toBe(404);
  });
});
