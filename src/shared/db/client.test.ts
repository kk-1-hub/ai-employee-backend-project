import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { db, pool } from './client';

afterAll(async () => {
  await pool.end();
});

describe('db client', () => {
  it('connects to postgres and returns 1', async () => {
    const r = await db.execute(sql`select 1 as v`);
    expect((r.rows[0] as { v: number }).v).toBe(1);
  });
});
