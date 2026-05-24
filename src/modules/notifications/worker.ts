import { Worker } from 'bullmq';
import { connection } from '../../shared/queue';
import { logger } from '../../shared/logger';
import { consumeSubscribeGrant, findAccountOpenId, findNotificationById, findUsableSubscribeGrant } from './repository';
import { sendWechatSubscribeMessage } from '../../shared/wechat';
import type { NotificationDispatchJob } from './queue';

export function createNotificationsWorker() {
  return new Worker<NotificationDispatchJob>(
    'notifications',
    async (job) => {
      const notification = await findNotificationById(job.data.notificationId);
      if (!notification) {
        logger.info({ notificationId: job.data.notificationId }, 'notification dispatch skipped: missing notification');
        return;
      }

      const account = await findAccountOpenId(notification.accountId);
      if (!account?.openId) {
        logger.info({ notificationId: job.data.notificationId }, 'notification dispatch skipped: missing account');
        return;
      }

      const grant = await findUsableSubscribeGrant(notification.accountId);
      if (!grant) {
        logger.info({ notificationId: job.data.notificationId }, 'notification dispatch skipped: no grant');
        return;
      }

      const result = await sendWechatSubscribeMessage({
        openId: account.openId,
        templateId: grant.templateId,
        data: {
          thing1: { value: 'AI 员工已开始工作' },
          thing2: { value: job.data.notificationId },
        },
      });
      if (result.sent) {
        await consumeSubscribeGrant(grant.id);
      }
      logger.info({ notificationId: job.data.notificationId, sent: result.sent }, 'notification dispatch processed');
    },
    { connection },
  );
}
