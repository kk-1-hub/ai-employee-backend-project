import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const url = process.env.DATABASE_URL ?? 'postgresql://qianlipin:qianlipin_dev@localhost:5432/qianlipin';

export const pool = new Pool({ connectionString: url, max: 10 });

export const db = drizzle(pool, { schema });

export type Db = typeof db;
