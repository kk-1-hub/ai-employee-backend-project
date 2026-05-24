import { Router } from 'express';
import { validateBody } from '../../shared/http/validation';
import { logoutBodySchema, refreshBodySchema, wechatLoginBodySchema, type LogoutBody, type RefreshBody, type WechatLoginBody } from './dto';
import { loginWithWechat, logout, refreshAccessToken } from './service';

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/wechat/login', validateBody(wechatLoginBodySchema), async (req, res, next) => {
    try {
      res.json(await loginWithWechat(req.body as WechatLoginBody));
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', validateBody(refreshBodySchema), async (req, res, next) => {
    try {
      const body = req.body as RefreshBody;
      res.json(await refreshAccessToken(body.refreshToken));
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', validateBody(logoutBodySchema), async (req, res, next) => {
    try {
      const body = req.body as LogoutBody;
      await logout(body.refreshToken);
      res.json({ status: 'ok' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
