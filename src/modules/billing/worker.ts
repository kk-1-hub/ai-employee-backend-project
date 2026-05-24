import { Worker } from 'bullmq';
import { connection } from '../../shared/queue';
import { logger } from '../../shared/logger';
import { settleRevenueLedgerByOrder } from '../orders/repository';
import type { RevenueSettlementJob } from './queue';

export function createBillingWorker() {
  return new Worker<RevenueSettlementJob>(
    'billing',
    async (job) => {
      await settleRevenueLedgerByOrder(job.data.orderId);
      logger.info({ orderId: job.data.orderId }, 'revenue ledger settled');
    },
    { connection },
  );
}
