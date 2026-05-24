export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: string,
    status: number,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface ErrorResponse {
  code: string;
  message: string;
  traceId: string;
  details?: unknown;
}

export function toErrorResponse(err: unknown, traceId: string): ErrorResponse {
  if (err instanceof AppError) {
    const response: ErrorResponse = {
      code: err.code,
      message: err.message,
      traceId,
    };
    if (err.details !== undefined) response.details = err.details;
    return response;
  }

  return { code: 'INTERNAL', message: 'Internal server error', traceId };
}
