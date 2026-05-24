import express from 'express';
import { describe, expect, it } from 'vitest';
import { AppError } from '../errors';
import { errorHandler, reqId } from './req-id';

async function call(app: express.Express, path: string) {
  const server = app.listen(0);
  const port = (server.address() as { port: number }).port;
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  const body = await res.json();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return { status: res.status, body, headers: res.headers };
}

describe('reqId + errorHandler', () => {
  it('attaches traceId to req and response header', async () => {
    const app = express();
    app.use(reqId());
    app.get('/x', (req, res) => res.json({ traceId: (req as express.Request & { traceId: string }).traceId }));
    const r = await call(app, '/x');
    expect(r.body.traceId).toMatch(/^[A-Za-z0-9_-]{16,}$/);
    expect(r.headers.get('x-trace-id')).toBe(r.body.traceId);
  });

  it('errorHandler returns AppError envelope with the same traceId', async () => {
    const app = express();
    app.use(reqId());
    app.get('/x', () => {
      throw new AppError('AGENT_NOT_FOUND', 404, 'nope');
    });
    app.use(errorHandler());
    const r = await call(app, '/x');
    expect(r.status).toBe(404);
    expect(r.body).toMatchObject({ code: 'AGENT_NOT_FOUND', message: 'nope' });
    expect(r.body.traceId).toBe(r.headers.get('x-trace-id'));
  });
});
