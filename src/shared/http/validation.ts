import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../errors';

export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(new AppError('VALIDATION_ERROR', 400, 'Invalid request body', result.error.flatten()));
      return;
    }
    req.body = result.data;
    next();
  };
}
