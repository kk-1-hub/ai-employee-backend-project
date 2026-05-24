import { Router, type Request } from 'express';
import { validateBody } from '../../shared/http/validation';
import { wechatNotifyBodySchema, type WechatNotifyBody } from './dto';
import { applyPaidOrder } from '../orders/service';
import { parseWechatPayNotify } from './wechat-notify';

export function createPaymentsRouter(): Router {
  const router = Router();

  router.post('/payments/wechat/notify', validateBody(wechatNotifyBodySchema), async (req, res, next) => {
    try {
      const body = await parseWechatPayNotify({
        body: req.body as WechatNotifyBody,
        rawBody: (req as Request & { rawBody?: Buffer }).rawBody,
        headers: {
          'wechatpay-timestamp': String(req.header('wechatpay-timestamp') ?? ''),
          'wechatpay-nonce': String(req.header('wechatpay-nonce') ?? ''),
          'wechatpay-signature': String(req.header('wechatpay-signature') ?? ''),
          'wechatpay-serial': String(req.header('wechatpay-serial') ?? ''),
        },
      });
      res.json(await applyPaidOrder(body.orderId, body.transactionId));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
