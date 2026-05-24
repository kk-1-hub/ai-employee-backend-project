import { nanoid } from 'nanoid';
import { AppError } from '../../shared/errors';
import type { CreateOrderBody } from './dto';
import {
  createOrder,
  createRevenueLedger,
  createSubscription,
  findAccount,
  findAgent,
  findOrder,
  findPricing,
  findRevenueLedgerByOrder,
  findSubscriptionByOrder,
  listOrders,
  markOrderPaid,
  setOrderPrepay,
  type Order,
} from './repository';
import { publishOrderPaidNotification } from '../notifications/service';
import { enqueueRevenueSettlement } from '../billing/queue';
import { createWechatJsapiPayment, hasWechatPayConfig } from '../payments/wechat-pay';

function assertOrderOwner(order: Order, userId: string) {
  if (order.userId !== userId) throw new AppError('ORDER_NOT_FOUND', 404, 'Order not found');
}

function computeExpiresAt(order: Order): { expiresAt: Date | null; remainingUnits: number | null } {
  const now = new Date();
  if (order.mode === 'monthly') {
    return { expiresAt: new Date(now.getTime() + order.period * 30 * 24 * 60 * 60 * 1000), remainingUnits: null };
  }
  if (order.mode === 'daily') {
    return { expiresAt: new Date(now.getTime() + order.period * 24 * 60 * 60 * 1000), remainingUnits: null };
  }
  if (order.mode === 'per_task') {
    return { expiresAt: null, remainingUnits: order.period };
  }
  return { expiresAt: null, remainingUnits: null };
}

export async function createCheckoutOrder(userId: string, input: CreateOrderBody) {
  const pricing = await findPricing(input.pricingId);
  if (!pricing || pricing.agentId !== input.agentId) {
    throw new AppError('ORDER_PRICING_NOT_FOUND', 404, 'Pricing not found');
  }
  const amount = (Number(pricing.basePrice) * input.period).toFixed(2);
  const order = await createOrder({
    userId,
    agentId: input.agentId,
    pricingId: input.pricingId,
    mode: pricing.mode,
    amount,
    period: input.period,
  });
  return { order };
}

export async function listMyOrders(userId: string) {
  return { items: await listOrders(userId) };
}

export async function getMyOrder(userId: string, orderId: string) {
  const order = await findOrder(orderId);
  if (!order) throw new AppError('ORDER_NOT_FOUND', 404, 'Order not found');
  assertOrderOwner(order, userId);
  return { order };
}

export async function createWechatPayParams(userId: string, orderId: string) {
  const order = await findOrder(orderId);
  if (!order) throw new AppError('ORDER_NOT_FOUND', 404, 'Order not found');
  assertOrderOwner(order, userId);
  if (order.status !== 'pending_payment') {
    throw new AppError('ORDER_PAY_INVALID_STATUS', 409, 'Order is not pending payment');
  }

  if (hasWechatPayConfig()) {
    const account = await findAccount(userId);
    if (!account) throw new AppError('ACCOUNT_NOT_FOUND', 404, 'Account not found');
    const params = await createWechatJsapiPayment({ order, openId: account.openId });
    await setOrderPrepay(order.id, params.package.replace(/^prepay_id=/, ''));
    return params;
  }

  const prepayId = order.wechatPrepayId ?? `dev_prepay_${order.id}_${nanoid(8)}`;
  await setOrderPrepay(order.id, prepayId);
  return {
    timeStamp: String(Math.floor(Date.now() / 1000)),
    nonceStr: nanoid(24),
    package: `prepay_id=${prepayId}`,
    signType: 'MD5',
    paySign: `dev_${nanoid(24)}`,
  };
}

export async function applyPaidOrder(orderId: string, transactionId: string) {
  let order = await findOrder(orderId);
  if (!order) throw new AppError('ORDER_NOT_FOUND', 404, 'Order not found');

  let createdSubscription = false;
  if (order.status !== 'paid') {
    order = await markOrderPaid(order.id, transactionId);
  }

  const existingSubscription = await findSubscriptionByOrder(order.id);
  if (!existingSubscription) {
    await createSubscription({ order, ...computeExpiresAt(order) });
    createdSubscription = true;
  }

  const existingLedger = await findRevenueLedgerByOrder(order.id);
  if (!existingLedger) {
    const agent = await findAgent(order.agentId);
    if (!agent) throw new AppError('AGENT_NOT_FOUND', 404, 'Agent not found');
    await createRevenueLedger({
      developerId: agent.developerId,
      agentId: order.agentId,
      orderId: order.id,
      gross: String(order.amount),
    });
    await enqueueRevenueSettlement(order.id);
  }

  if (createdSubscription) {
    const agent = await findAgent(order.agentId);
    if (agent) {
      await publishOrderPaidNotification({
        accountId: order.userId,
        orderId: order.id,
        agentName: agent.name,
      });
    }
  }

  return { status: 'ok', order };
}
