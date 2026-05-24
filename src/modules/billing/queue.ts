import { makeQueue } from '../../shared/queue';

export interface RevenueSettlementJob {
  orderId: string;
}

export function createBillingQueue() {
  return makeQueue<RevenueSettlementJob>('billing');
}

export async function enqueueRevenueSettlement(orderId: string) {
  const queue = createBillingQueue();
  try {
    await queue.add('settle_revenue_ledger', { orderId });
  } finally {
    await queue.close();
  }
}
