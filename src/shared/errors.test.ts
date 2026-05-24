import { describe, expect, it } from 'vitest';
import { AppError, toErrorResponse } from './errors';

describe('AppError', () => {
  it('carries code, status, message', () => {
    const e = new AppError('AGENT_NOT_FOUND', 404, 'agent missing');
    expect(e.code).toBe('AGENT_NOT_FOUND');
    expect(e.status).toBe(404);
    expect(e.message).toBe('agent missing');
  });
});

describe('toErrorResponse', () => {
  it('serializes AppError to envelope', () => {
    const e = new AppError('AGENT_NOT_FOUND', 404, 'agent missing', { agentId: 'x' });
    expect(toErrorResponse(e, 'trace-1')).toEqual({
      code: 'AGENT_NOT_FOUND',
      message: 'agent missing',
      traceId: 'trace-1',
      details: { agentId: 'x' },
    });
  });

  it('masks unknown errors as INTERNAL', () => {
    const r = toErrorResponse(new Error('boom'), 'trace-2');
    expect(r.code).toBe('INTERNAL');
    expect(r.traceId).toBe('trace-2');
    expect(r.message).toBe('Internal server error');
  });
});
