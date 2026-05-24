import { AppError } from '../../shared/errors';
import { getAgentDetail } from '../agents/repository';
import { createCheckoutOrder } from '../orders/service';
import { findOrder } from '../orders/repository';
import type { SubscriptionReviewBody } from './dto';
import {
  cancelSubscription,
  createSubscriptionReview,
  getActiveSubscription,
  getSubscription,
  listSubscriptions,
  listWorkLogs,
  createWorkLog,
} from './repository';

async function requireOwnedSubscription(userId: string, subscriptionId: string) {
  const subscription = await getSubscription(subscriptionId);
  if (!subscription || subscription.userId !== userId) {
    throw new AppError('SUBSCRIPTION_NOT_FOUND', 404, 'Subscription not found');
  }
  return subscription;
}

export async function getMySubscriptions(userId: string) {
  const items = await listSubscriptions(userId);
  const enriched = await Promise.all(
    items.map(async (subscription) => ({
      subscriptionId: subscription.id,
      agentId: subscription.agentId,
      status: subscription.status,
      expiresAt: subscription.expiresAt,
      agent: await getAgentDetail(subscription.agentId),
      today: {
        replies: 0,
        conversionRate: 0,
        tokens: 0,
      },
    })),
  );
  return {
    items: enriched,
  };
}

export async function getMySubscription(userId: string, subscriptionId: string) {
  const subscription = await requireOwnedSubscription(userId, subscriptionId);
  return { subscription };
}

export async function getMySubscriptionWorkLogs(userId: string, subscriptionId: string) {
  const subscription = await requireOwnedSubscription(userId, subscriptionId);
  return { items: await listWorkLogs(subscriptionId) };
}

export async function renewMySubscription(userId: string, subscriptionId: string) {
  const subscription = await requireOwnedSubscription(userId, subscriptionId);
  const originalOrder = await findOrder(subscription.orderId);
  if (!originalOrder) throw new AppError('ORDER_NOT_FOUND', 404, 'Order not found');
  return createCheckoutOrder(userId, {
    agentId: subscription.agentId,
    pricingId: originalOrder.pricingId,
    period: originalOrder.period,
  });
}

export async function cancelMySubscription(userId: string, subscriptionId: string) {
  await requireOwnedSubscription(userId, subscriptionId);
  return { subscription: await cancelSubscription(subscriptionId) };
}

export async function reviewMySubscription(userId: string, subscriptionId: string, input: SubscriptionReviewBody) {
  const subscription = await requireOwnedSubscription(userId, subscriptionId);
  const daysUsed = subscription.startsAt
    ? Math.max(0, Math.ceil((Date.now() - subscription.startsAt.getTime()) / (24 * 60 * 60 * 1000)))
    : null;
  return {
    review: await createSubscriptionReview({
      agentId: subscription.agentId,
      userId,
      rating: input.rating,
      content: input.content,
      daysUsed,
    }),
  };
}

export async function recordInterviewWorkLog(input: {
  userId: string;
  agentId: string;
  replyTokens: number;
  metadata: Record<string, unknown>;
}) {
  const subscription = await getActiveSubscription(input.userId, input.agentId);
  if (!subscription) return null;
  return createWorkLog({
    subscriptionId: subscription.id,
    taskType: 'reply',
    tokens: input.replyTokens,
    metadata: input.metadata,
  });
}
