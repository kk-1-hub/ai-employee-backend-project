import { Router } from 'express';
import { getCurrentUser, requireAuth } from '../../shared/auth/current-user';
import { validateBody } from '../../shared/http/validation';
import { createOrderBodySchema, type CreateOrderBody } from './dto';
import { createCheckoutOrder, createWechatPayParams, getMyOrder, listMyOrders } from './service';

export function createOrdersRouter(): Router {
  const router = Router();

  router.get('/orders', requireAuth(), async (req, res, next) => {
    try {
      res.json(await listMyOrders(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders', requireAuth(), validateBody(createOrderBodySchema), async (req, res, next) => {
    try {
      res.json(await createCheckoutOrder(getCurrentUser(req).accountId, req.body as CreateOrderBody));
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders/:id', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getMyOrder(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:id/pay/wechat', requireAuth(), async (req, res, next) => {
    try {
      res.json(await createWechatPayParams(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
