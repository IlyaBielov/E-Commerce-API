import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { BadRequestError } from '../errors';

export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const { path, message } = result.error.issues[0];
      const field = path.join('.');
      return next(new BadRequestError(field ? `${field}: ${message}` : message));
    }

    req.body = result.data;
    next();
  };
