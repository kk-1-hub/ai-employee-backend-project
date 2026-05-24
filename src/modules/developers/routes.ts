import { Router } from 'express';
import { requireAdmin } from '../../shared/auth/admin';
import { getCurrentUser, requireAuth } from '../../shared/auth/current-user';
import { validateBody } from '../../shared/http/validation';
import {
  developerAgentBodySchema,
  providerBindingBodySchema,
  reviewBodySchema,
  type DeveloperAgentBody,
  type ProviderBindingBody,
  type ReviewBody,
  type WithdrawalBody,
  withdrawalBodySchema,
} from './dto';
import {
  createMyDeveloperAgent,
  createMyWithdrawal,
  getDeveloperDashboard,
  getMyProviderBinding,
  listMyDeveloperAgents,
  listMyRevenue,
  offlineMyDeveloperAgent,
  reviewAgent,
  reviewDeveloper,
  submitMyDeveloperAgent,
  testMyProviderBinding,
  updateMyDeveloperAgent,
  updateMyProviderBinding,
} from './service';

export function createDevelopersRouter(): Router {
  const router = Router();

  router.get('/developer/dashboard', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getDeveloperDashboard(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  router.get('/developer/agents', requireAuth(), async (req, res, next) => {
    try {
      res.json(await listMyDeveloperAgents(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/developer/agents', requireAuth(), validateBody(developerAgentBodySchema), async (req, res, next) => {
    try {
      res.json(await createMyDeveloperAgent(getCurrentUser(req).accountId, req.body as DeveloperAgentBody));
    } catch (err) {
      next(err);
    }
  });

  router.put('/developer/agents/:id', requireAuth(), validateBody(developerAgentBodySchema), async (req, res, next) => {
    try {
      res.json(await updateMyDeveloperAgent(getCurrentUser(req).accountId, String(req.params.id), req.body as DeveloperAgentBody));
    } catch (err) {
      next(err);
    }
  });

  router.post('/developer/agents/:id/submit-review', requireAuth(), async (req, res, next) => {
    try {
      res.json(await submitMyDeveloperAgent(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/developer/agents/:id/offline', requireAuth(), async (req, res, next) => {
    try {
      res.json(await offlineMyDeveloperAgent(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/developer/agents/:id/bindings', requireAuth(), async (req, res, next) => {
    try {
      res.json(await getMyProviderBinding(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.put('/developer/agents/:id/bindings', requireAuth(), validateBody(providerBindingBodySchema), async (req, res, next) => {
    try {
      res.json(
        await updateMyProviderBinding(
          getCurrentUser(req).accountId,
          String(req.params.id),
          req.body as ProviderBindingBody,
        ),
      );
    } catch (err) {
      next(err);
    }
  });

  router.post('/developer/agents/:id/test-call', requireAuth(), async (req, res, next) => {
    try {
      res.json(await testMyProviderBinding(getCurrentUser(req).accountId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/developer/revenue', requireAuth(), async (req, res, next) => {
    try {
      res.json(await listMyRevenue(getCurrentUser(req).accountId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/developer/withdrawals', requireAuth(), validateBody(withdrawalBodySchema), async (req, res, next) => {
    try {
      res.json(await createMyWithdrawal(getCurrentUser(req).accountId, req.body as WithdrawalBody));
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createAdminRouter(): Router {
  const router = Router();

  router.post('/admin/developers/:id/review', requireAdmin(), validateBody(reviewBodySchema), async (req, res, next) => {
    try {
      res.json(await reviewDeveloper(String(req.params.id), req.body as ReviewBody));
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/agents/:id/review', requireAdmin(), validateBody(reviewBodySchema), async (req, res, next) => {
    try {
      res.json(await reviewAgent(String(req.params.id), req.body as ReviewBody));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
