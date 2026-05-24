import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import { agents, reviews, subscriptions, workLogs } from '../../shared/db/schema';

export type Subscription = typeof subscriptions.$inferSelect;
export type WorkLog = typeof workLogs.$inferSelect;

export async function listSubscriptions(userId: string): Promise<Subscription[]> {
  return db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.createdAt));
}

export async function getSubscription(subscriptionId: string): Promise<Subscription | undefined> {
  const rows = await db.select().from(subscriptions).where(eq(subscriptions.id, subscriptionId)).limit(1);
  return rows[0];
}

export async function getActiveSubscription(userId: string, agentId: string): Promise<Subscription | undefined> {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), eq(subscriptions.agentId, agentId), eq(subscriptions.status, 'active')))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);
  return rows[0];
}

export async function listWorkLogs(subscriptionId: string): Promise<WorkLog[]> {
  return db
    .select()
    .from(workLogs)
    .where(eq(workLogs.subscriptionId, subscriptionId))
    .orderBy(desc(workLogs.occurredAt));
}

export async function createWorkLog(input: {
  subscriptionId: string;
  taskType: string;
  tokens: number;
  metadata: Record<string, unknown>;
  conversionValue?: string | null;
}) {
  const [log] = await db
    .insert(workLogs)
    .values({
      subscriptionId: input.subscriptionId,
      taskType: input.taskType,
      tokens: input.tokens,
      metadata: input.metadata,
      conversionValue: input.conversionValue ?? null,
    })
    .returning();
  return log;
}

export async function cancelSubscription(subscriptionId: string) {
  const [subscription] = await db
    .update(subscriptions)
    .set({ status: 'cancelled', autoRenew: false, updatedAt: new Date() })
    .where(eq(subscriptions.id, subscriptionId))
    .returning();
  return subscription;
}

export async function createSubscriptionReview(input: {
  agentId: string;
  userId: string;
  rating: number;
  content?: string;
  daysUsed: number | null;
}) {
  const [review] = await db
    .insert(reviews)
    .values({
      agentId: input.agentId,
      userId: input.userId,
      rating: input.rating,
      content: input.content,
      daysUsed: input.daysUsed,
    })
    .returning();

  const agentReviews = await db.select().from(reviews).where(eq(reviews.agentId, input.agentId));
  const average = agentReviews.reduce((sum, item) => sum + item.rating, 0) / agentReviews.length;
  await db
    .update(agents)
    .set({
      rating: average.toFixed(2),
      ratingCount: agentReviews.length,
      updatedAt: new Date(),
    })
    .where(eq(agents.id, input.agentId));

  return review;
}
