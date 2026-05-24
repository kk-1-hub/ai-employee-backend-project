import { Router } from 'express';
import { readAgentDetail, getDiscoverHome, queryAgents, readAgentReviews } from './service';

function parseNumber(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function createAgentsRouter(): Router {
  const router = Router();

  router.get('/discover/home', async (_req, res, next) => {
    try {
      res.json(await getDiscoverHome());
    } catch (err) {
      next(err);
    }
  });

  router.get('/agents', async (req, res, next) => {
    try {
      res.json(
        await queryAgents(
          {
            category: req.query.category as string | undefined,
            level: req.query.level as string | undefined,
            devLevel: req.query.dev_level as string | undefined,
            mode: req.query.mode as string | undefined,
            priceMin: parseNumber(req.query.price_min as string | undefined),
            priceMax: parseNumber(req.query.price_max as string | undefined),
            sort: (req.query.sort as any) ?? 'recommend',
          },
          parseNumber(req.query.page as string | undefined) ?? 1,
          parseNumber(req.query.page_size as string | undefined) ?? 10,
        ),
      );
    } catch (err) {
      next(err);
    }
  });

  router.get('/agents/:id', async (req, res, next) => {
    try {
      res.json(await readAgentDetail(req.params.id));
    } catch (err) {
      next(err);
    }
  });

  router.get('/agents/:id/reviews', async (req, res, next) => {
    try {
      res.json(
        await readAgentReviews(
          req.params.id,
          parseNumber(req.query.page as string | undefined) ?? 1,
          parseNumber(req.query.page_size as string | undefined) ?? 10,
        ),
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}
