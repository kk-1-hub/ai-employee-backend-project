import { makeQueue } from '../../shared/queue';

export interface NotificationDispatchJob {
  notificationId: string;
}

export function createNotificationsQueue() {
  return makeQueue<NotificationDispatchJob>('notifications');
}

export async function enqueueNotificationDispatch(notificationId: string) {
  const queue = createNotificationsQueue();
  try {
    await queue.add('send_subscription_message', { notificationId });
  } finally {
    await queue.close();
  }
}
