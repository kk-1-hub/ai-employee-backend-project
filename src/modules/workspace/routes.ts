import { Router } from 'express';
import { getCurrentUser, requireAuth } from '../../shared/auth/current-user';
import { validateBody } from '../../shared/http/validation';
import { subscriptionReviewBodySchema, type SubscriptionReviewBody } from './dto';
import {
  cancelMySubscription,
  getMySubscription,
  getMySubscriptionWorkLogs,
  getMySubscriptions,
  renewMySubscription,
  reviewMySubscription,
} from './service';

export function createWorkspaceRouter(): Router {
  const router = Router();

  router.get('/me/subscriptions', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getMySubscriptions(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  router.get('/me/subscriptions/:id', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getMySubscription(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/me/subscriptions/:id/work-logs', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getMySubscriptionWorkLogs(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/me/subscriptions/:id/renew', requireAuth(), async (req, res, next) => {
    try {
      res.json(await renewMySubscription(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/me/subscriptions/:id/cancel', requireAuth(), async (req, res, next) => {
    try {
      res.json(await cancelMySubscription(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/me/subscriptions/:id/reviews', requireAuth(), validateBody(subscriptionReviewBodySchema), async (req, res, next) => {
    try {
      res.json(await reviewMySubscription(getCurrentUser(req).accountId, String(req.params.id), req.body as SubscriptionReviewBody));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
