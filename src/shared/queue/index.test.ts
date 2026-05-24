import { afterAll, describe, expect, it } from 'vitest';
import { connection, makeQueue } from './index';

afterAll(async () => {
  await connection.quit();
});

describe('queue', () => {
  it('connects to redis', async () => {
    const r = await connection.ping();
    expect(r).toBe('PONG');
  });

  it('makeQueue returns a working Queue', async () => {
    const q = makeQueue('test-queue');
    await q.add('echo', { hello: 'world' });
    const counts = await q.getJobCounts();
    expect(counts.waiting + counts.active + counts.delayed).toBeGreaterThanOrEqual(1);
    await q.drain();
    await q.close();
  });
});
