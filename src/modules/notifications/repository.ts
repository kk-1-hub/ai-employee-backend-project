import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import { accounts, notifications, wechatSubscribeGrants } from '../../shared/db/schema';

export async function createSubscribeGrant(accountId: string, templateId: string, count: number) {
  const [grant] = await db
    .insert(wechatSubscribeGrants)
    .values({ accountId, templateId, grantedCount: count })
    .returning();
  return grant;
}

export async function findAccountOpenId(accountId: string) {
  const [account] = await db.select({ openId: accounts.openId }).from(accounts).where(eq(accounts.id, accountId)).limit(1);
  return account;
}

export async function findUsableSubscribeGrant(accountId: string) {
  const [grant] = await db
    .select()
    .from(wechatSubscribeGrants)
    .where(eq(wechatSubscribeGrants.accountId, accountId))
    .orderBy(desc(wechatSubscribeGrants.grantedAt))
    .limit(1);
  if (!grant || grant.usedCount >= grant.grantedCount) return null;
  return grant;
}

export async function consumeSubscribeGrant(grantId: number) {
  const [grant] = await db
    .update(wechatSubscribeGrants)
    .set({ usedCount: sql`${wechatSubscribeGrants.usedCount} + 1` })
    .where(eq(wechatSubscribeGrants.id, grantId))
    .returning();
  return grant;
}

export async function listNotificationInbox(accountId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.accountId, accountId))
    .orderBy(desc(notifications.createdAt));
}

export async function findNotificationById(notificationId: string) {
  const [notification] = await db
    .select()
    .from(notifications)
    .where(eq(notifications.id, notificationId))
    .limit(1);
  return notification;
}

export async function findNotification(accountId: string, notificationId: string) {
  const [notification] = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.id, notificationId), eq(notifications.accountId, accountId)))
    .limit(1);
  return notification;
}

export async function markNotificationRead(accountId: string, notificationId: string) {
  const [notification] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, notificationId), eq(notifications.accountId, accountId)))
    .returning();
  return notification;
}

export async function markAllNotificationsRead(accountId: string) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(eq(notifications.accountId, accountId));
}

export async function createNotification(input: {
  accountId: string;
  type: string;
  title: string;
  body: string;
  link?: string | null;
}) {
  const [notification] = await db
    .insert(notifications)
    .values({
      accountId: input.accountId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? null,
    })
    .returning();
  return notification;
}
