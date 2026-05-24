import type { RequestHandler } from 'express';
import { AppError } from '../errors';

export function requireAdmin(): RequestHandler {
  return (req, _res, next) => {
    const expected = process.env.ADMIN_TOKEN;
    if (!expected) {
      next(new AppError('ADMIN_TOKEN_NOT_CONFIGURED', 500, 'Admin token is not configured'));
      return;
    }

    const actual = req.header('x-admin-token');
    if (!actual || actual !== expected) {
      next(new AppError('ADMIN_REQUIRED', 401, 'Admin token is required'));
      return;
    }

    next();
  };
}
