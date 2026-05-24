import 'dotenv/config';
import { connection } from './shared/queue';
import { logger } from './shared/logger';
import { createBillingWorker } from './modules/billing/worker';
import { createNotificationsWorker } from './modules/notifications/worker';

const workers: { close: () => Promise<unknown> }[] = [];

workers.push(createBillingWorker());
workers.push(createNotificationsWorker());

function shutdown() {
  logger.info('worker shutdown signal received');
  Promise.allSettled([...workers.map((worker) => worker.close()), connection.quit()]).finally(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

logger.info({ registered: workers.length }, 'worker entrypoint started (no jobs registered yet)');
