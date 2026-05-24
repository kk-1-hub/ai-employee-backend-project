import { eq } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import { accounts } from '../../shared/db/schema';

export type Account = typeof accounts.$inferSelect;

export async function findAccountByOpenId(openId: string): Promise<Account | undefined> {
  const rows = await db.select().from(accounts).where(eq(accounts.openId, openId)).limit(1);
  return rows[0];
}

export async function findAccountById(accountId: string): Promise<Account | undefined> {
  const rows = await db.select().from(accounts).where(eq(accounts.id, accountId)).limit(1);
  return rows[0];
}

export async function createAccount(input: {
  openId: string;
  unionId?: string;
  phone?: string;
  nickname?: string;
  avatarUrl?: string;
}): Promise<Account> {
  const rows = await db
    .insert(accounts)
    .values({
      openId: input.openId,
      unionId: input.unionId,
      phone: input.phone,
      nickname: input.nickname,
      avatarUrl: input.avatarUrl,
    })
    .returning();
  return rows[0];
}
