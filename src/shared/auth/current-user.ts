import type { Request, RequestHandler } from 'express';
import { AppError } from '../errors';
import { verifyAccessToken } from './token';

export interface CurrentUser {
  accountId: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: CurrentUser;
}

export function requireAuth(): RequestHandler {
  return (req, _res, next) => {
    const header = req.header('authorization');
    const match = header?.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      next(new AppError('AUTH_REQUIRED', 401, 'Authorization bearer token is required'));
      return;
    }

    try {
      const payload = verifyAccessToken(match[1]);
      (req as AuthenticatedRequest).auth = { accountId: payload.sub };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function getCurrentUser(req: Request): CurrentUser {
  const current = (req as AuthenticatedRequest).auth;
  if (!current) {
    throw new AppError('AUTH_REQUIRED', 401, 'Authorization bearer token is required');
  }
  return current;
}
