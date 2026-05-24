import { Router } from 'express';
import { getCurrentUser, requireAuth } from '../../shared/auth/current-user';
import { validateBody } from '../../shared/http/validation';
import { subscribeGrantBodySchema, type SubscribeGrantBody } from './dto';
import { getNotificationInbox, grantNotifications, readAllNotifications, readNotification } from './service';

export function createNotificationsRouter(): Router {
  const router = Router();

  router.post('/notifications/subscribe-grant', requireAuth(), validateBody(subscribeGrantBodySchema), async (req, res, next) => {
    try {
      res.json(await grantNotifications(getCurrentUser(req).accountId, req.body as SubscribeGrantBody));
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications/inbox', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getNotificationInbox(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  router.put('/notifications/:id/read', requireAuth(), async (req, res, next) => {
    try {
      res.json(await readNotification(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.put('/notifications/read-all', requireAuth(), async (req, res, next) => {
    try {
      res.json(await readAllNotifications(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
