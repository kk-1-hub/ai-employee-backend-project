import { Router } from 'express';
import { getCurrentUser, requireAuth } from '../../shared/auth/current-user';
import { validateBody } from '../../shared/http/validation';
import { createInterviewSessionBodySchema, type CreateInterviewSessionBody } from './dto';
import { closeInterviewSession, createInterviewSession, getInterviewMessages } from './service';

export function createInterviewRouter(): Router {
  const router = Router();

  router.post('/interview/sessions', requireAuth(), validateBody(createInterviewSessionBodySchema), async (req, res, next) => {
    try {
      const body = req.body as CreateInterviewSessionBody;
      res.json(await createInterviewSession(getCurrentUser(req).accountId, body.agentId));
    } catch (err) {
      next(err);
    }
  });

  router.get('/interview/sessions/:id/messages', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getInterviewMessages(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/interview/sessions/:id/close', requireAuth(), async (req, res, next) => {
    try {
      res.json(await closeInterviewSession(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
