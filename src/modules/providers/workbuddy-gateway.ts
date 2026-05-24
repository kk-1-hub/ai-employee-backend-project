import { Router } from 'express';
import { AppError } from '../../shared/errors';
import type { ChatInput } from './core';
import { LocalWorkbuddyProviderClient } from './workbuddy';

function assertGatewayEnabled() {
  if (process.env.WORKBUDDY_GATEWAY_ENABLED !== 'true') {
    throw new AppError('WORKBUDDY_GATEWAY_DISABLED', 404, 'WorkBuddy gateway is disabled');
  }
}

function requireGatewayKey(req: import('express').Request) {
  const expected = process.env.WORKBUDDY_GATEWAY_API_KEY;
  if (!expected) {
    throw new AppError('WORKBUDDY_GATEWAY_KEY_NOT_CONFIGURED', 500, 'WorkBuddy gateway API key is not configured');
  }

  const bearer = req.header('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const actual = bearer ?? req.header('x-workbuddy-key');
  if (actual !== expected) {
    throw new AppError('WORKBUDDY_GATEWAY_UNAUTHORIZED', 401, 'WorkBuddy gateway API key is required');
  }
}

function normalizeInput(body: unknown): ChatInput {
  const payload = (body ?? {}) as { input?: unknown } & Partial<ChatInput>;
  const input = (payload.input ?? payload) as Partial<ChatInput>;
  if (!input.content?.trim()) {
    throw new AppError('WORKBUDDY_GATEWAY_INPUT_INVALID', 400, 'input.content is required');
  }

  return {
    sessionId: input.sessionId ?? 'remote-session',
    agentId: input.agentId ?? 'remote-agent',
    userId: input.userId ?? 'remote-user',
    content: input.content,
    history: input.history,
  };
}

export function createWorkbuddyGatewayRouter() {
  const router = Router();
  const provider = new LocalWorkbuddyProviderClient();

  router.get('/workbuddy/health', async (req, res, next) => {
    try {
      assertGatewayEnabled();
      requireGatewayKey(req);
      res.json({ status: await provider.health() });
    } catch (err) {
      next(err);
    }
  });

  router.post('/workbuddy/chat', async (req, res, next) => {
    try {
      assertGatewayEnabled();
      requireGatewayKey(req);
      const input = normalizeInput(req.body);
      const stream = req.body?.stream !== false;

      if (!stream) {
        let output = '';
        for await (const chunk of provider.chat(input)) output += chunk.delta;
        res.json({ output });
        return;
      }

      res.status(200);
      res.setHeader('content-type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('cache-control', 'no-cache');
      res.setHeader('x-accel-buffering', 'no');

      try {
        for await (const chunk of provider.chat(input)) {
          res.write(`${JSON.stringify({ delta: chunk.delta })}\n`);
        }
        res.write(`${JSON.stringify({ done: true })}\n`);
        res.end();
      } catch (err) {
        res.write(
          `${JSON.stringify({
            error: err instanceof Error ? err.message : 'WorkBuddy gateway stream failed',
          })}\n`,
        );
        res.end();
      }
    } catch (err) {
      next(err);
    }
  });

  return router;
}
