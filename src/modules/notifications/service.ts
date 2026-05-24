import { AppError } from '../../shared/errors';
import { enqueueNotificationDispatch } from './queue';
import type { SubscribeGrantBody } from './dto';
import {
  createNotification,
  createSubscribeGrant,
  findNotification,
  listNotificationInbox,
  markAllNotificationsRead,
  markNotificationRead,
} from './repository';

export async function grantNotifications(accountId: string, input: SubscribeGrantBody) {
  return { grant: await createSubscribeGrant(accountId, input.templateId, input.count) };
}

export async function getNotificationInbox(accountId: string) {
  return { items: await listNotificationInbox(accountId) };
}

export async function readNotification(accountId: string, notificationId: string) {
  const notification = await findNotification(accountId, notificationId);
  if (!notification) throw new AppError('NOTIFICATION_NOT_FOUND', 404, 'Notification not found');
  return { notification: await markNotificationRead(accountId, notificationId) };
}

export async function readAllNotifications(accountId: string) {
  await markAllNotificationsRead(accountId);
  return { status: 'ok' as const };
}

export async function publishOrderPaidNotification(input: {
  accountId: string;
  orderId: string;
  agentName: string;
}) {
  const notification = await createNotification({
    accountId: input.accountId,
    type: 'order_paid',
    title: '录用已生效',
    body: `${input.agentName} 已成功录用并开始工作，订单 ${input.orderId} 已完成支付。`,
    link: '/pages/my-ai/index',
  });
  await enqueueNotificationDispatch(notification.id);
  return notification;
}
