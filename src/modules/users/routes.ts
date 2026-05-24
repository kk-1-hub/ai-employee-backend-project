import { Router } from 'express';
import { getCurrentUser, requireAuth } from '../../shared/auth/current-user';
import { validateBody } from '../../shared/http/validation';
import { becomeDeveloperBodySchema, profileBodySchema, type BecomeDeveloperBody, type ProfileBody } from './dto';
import { becomeDeveloper, getMe, updateProfile } from './service';

export function createUsersRouter(): Router {
  const router = Router();

  router.get('/me', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getMe(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  router.put('/me/profile', requireAuth(), validateBody(profileBodySchema), async (req, res, next) => {
    try {
      res.json(await updateProfile(getCurrentUser(req).accountId, req.body as ProfileBody));
    } catch (err) {
      next(err);
    }
  });

  router.post('/me/become-developer', requireAuth(), validateBody(becomeDeveloperBodySchema), async (req, res, next) => {
    try {
      res.json(await becomeDeveloper(getCurrentUser(req).accountId, req.body as BecomeDeveloperBody));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
