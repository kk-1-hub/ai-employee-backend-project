import express, { Router } from 'express';
import { getCurrentUser, requireAuth } from '../../shared/auth/current-user';
import { validateBody } from '../../shared/http/validation';
import { presignUploadBodySchema, type PresignUploadBody } from './dto';
import { createUploadPresign, uploadLocalObject } from './service';

export function createUploadsRouter(): Router {
  const router = Router();

  router.post('/uploads/presign', requireAuth(), validateBody(presignUploadBodySchema), async (req, res, next) => {
    try {
      res.json(await createUploadPresign(getCurrentUser(req).accountId, req.body as PresignUploadBody));
    } catch (err) {
      next(err);
    }
  });

  router.put('/uploads/local/:token', express.raw({ type: '*/*', limit: '10mb' }), async (req, res, next) => {
    try {
      res.json(await uploadLocalObject(String(req.params.token), req.body as Buffer));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
