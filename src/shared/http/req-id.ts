import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { nanoid } from 'nanoid';
import { AppError, toErrorResponse } from '../errors';
import { withTraceId } from '../logger';

interface RequestWithTraceId extends Request {
  traceId?: string;
}

export function reqId(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const incoming = req.header('x-trace-id');
    const id = incoming && /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : nanoid();
    (req as RequestWithTraceId).traceId = id;
    res.setHeader('x-trace-id', id);
    next();
  };
}

export function errorHandler(): ErrorRequestHandler {
  return (err, req, res, _next) => {
    const traceId = (req as RequestWithTraceId).traceId ?? 'no-trace';
    const status = err instanceof AppError ? err.status : 500;
    const log = withTraceId(traceId);
    if (status >= 500) log.error({ err }, 'request failed');
    else log.warn({ err }, 'request error');
    res.status(status).json(toErrorResponse(err, traceId));
  };
}
