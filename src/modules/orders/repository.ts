import { eq, desc } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import {
  accounts,
  agentPricing,
  agents,
  orders,
  revenueLedger,
  subscriptions,
} from '../../shared/db/schema';

export type Order = typeof orders.$inferSelect;
export type Pricing = typeof agentPricing.$inferSelect;
export type Agent = typeof agents.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;

export async function findPricing(pricingId: string): Promise<Pricing | undefined> {
  const rows = await db.select().from(agentPricing).where(eq(agentPricing.id, pricingId)).limit(1);
  return rows[0];
}

export async function findAgent(agentId: string): Promise<Agent | undefined> {
  const rows = await db.select().from(agents).where(eq(agents.id, agentId)).limit(1);
  return rows[0];
}

export async function findAccount(accountId: string) {
  const rows = await db.select().from(accounts).where(eq(accounts.id, accountId)).limit(1);
  return rows[0];
}

export async function createOrder(input: {
  userId: string;
  agentId: string;
  pricingId: string;
  mode: Pricing['mode'];
  amount: string;
  period: number;
}): Promise<Order> {
  const [order] = await db
    .insert(orders)
    .values({
      userId: input.userId,
      agentId: input.agentId,
      pricingId: input.pricingId,
      mode: input.mode,
      amount: input.amount,
      period: input.period,
    })
    .returning();
  return order;
}

export async function findOrder(orderId: string): Promise<Order | undefined> {
  const rows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  return rows[0];
}

export async function listOrders(userId: string): Promise<Order[]> {
  return db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt));
}

export async function setOrderPrepay(orderId: string, prepayId: string): Promise<Order> {
  const [order] = await db
    .update(orders)
    .set({ wechatPrepayId: prepayId, updatedAt: new Date() })
    .where(eq(orders.id, orderId))
    .returning();
  return order;
}

export async function markOrderPaid(orderId: string, transactionId: string): Promise<Order> {
  const [order] = await db
    .update(orders)
    .set({
      status: 'paid',
      wechatTransactionId: transactionId,
      paidAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(orders.id, orderId))
    .returning();
  return order;
}

export async function findSubscriptionByOrder(orderId: string): Promise<Subscription | undefined> {
  const rows = await db.select().from(subscriptions).where(eq(subscriptions.orderId, orderId)).limit(1);
  return rows[0];
}

export async function createSubscription(input: {
  order: Order;
  expiresAt: Date | null;
  remainingUnits: number | null;
}): Promise<Subscription> {
  const [subscription] = await db
    .insert(subscriptions)
    .values({
      orderId: input.order.id,
      userId: input.order.userId,
      agentId: input.order.agentId,
      pricingMode: input.order.mode,
      status: 'active',
      expiresAt: input.expiresAt,
      remainingUnits: input.remainingUnits,
    })
    .returning();
  return subscription;
}

export async function findRevenueLedgerByOrder(orderId: string) {
  const rows = await db.select().from(revenueLedger).where(eq(revenueLedger.orderId, orderId)).limit(1);
  return rows[0];
}

export async function settleRevenueLedgerByOrder(orderId: string) {
  const [row] = await db
    .update(revenueLedger)
    .set({ status: 'settled', settledAt: new Date() })
    .where(eq(revenueLedger.orderId, orderId))
    .returning();
  return row;
}

export async function createRevenueLedger(input: {
  developerId: string;
  agentId: string;
  orderId: string;
  gross: string;
}) {
  const gross = Number(input.gross);
  const platformFee = Math.round(gross * 0.15 * 100) / 100;
  const net = Math.round((gross - platformFee) * 100) / 100;
  const [row] = await db
    .insert(revenueLedger)
    .values({
      developerId: input.developerId,
      agentId: input.agentId,
      orderId: input.orderId,
      source: 'subscription',
      gross: input.gross,
      platformFee: platformFee.toFixed(2),
      net: net.toFixed(2),
      status: 'pending',
    })
    .returning();
  return row;
}
