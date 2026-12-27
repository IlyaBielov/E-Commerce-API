import type { ErrorRequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';
import { mapDatabaseError } from '../../db/errors';
import { CustomAPIError } from '../errors';

const fallback = 'Something went wrong try again later';

export const errorHandlerMiddleware: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) return next(err);

  err = mapDatabaseError(err);
  if (err instanceof CustomAPIError && err.statusCode !== StatusCodes.INTERNAL_SERVER_ERROR) {
    return res.status(err.statusCode).json({ msg: err.message });
  }

  // Помилки парсера можуть містити фрагменти запиту. Не повертаємо їх клієнту.
  if (
    err instanceof Error &&
    'status' in err &&
    typeof err.status === 'number' &&
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status < 500
  ) {
    return res.status(err.status).json({ msg: 'Invalid request' });
  }

  console.error(
    'Internal server error',
    req.method,
    err instanceof Error ? err.name : 'UnknownError'
  );
  return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ msg: fallback });
};
