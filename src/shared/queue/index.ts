import { Queue, type QueueOptions } from 'bullmq';
import IORedis from 'ioredis';

const url = process.env.REDIS_URL ?? 'redis://localhost:6379';

export const connection = new IORedis(url, { maxRetriesPerRequest: null });

export function makeQueue<T = unknown>(name: string, opts: Partial<QueueOptions> = {}): Queue<T> {
  return new Queue<T>(name, { connection, ...opts });
}
