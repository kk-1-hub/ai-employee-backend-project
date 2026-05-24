import { describe, expect, it } from 'vitest';
import { logger, withTraceId } from './logger';

describe('logger', () => {
  it('exposes pino-compatible info/warn/error methods', () => {
    expect(typeof logger.info).toBe('function');
    expect(typeof logger.warn).toBe('function');
    expect(typeof logger.error).toBe('function');
  });

  it('withTraceId returns a child logger that includes traceId in bindings', () => {
    const child = withTraceId('trace-abc');
    expect(child.bindings()).toMatchObject({ traceId: 'trace-abc' });
  });
});
