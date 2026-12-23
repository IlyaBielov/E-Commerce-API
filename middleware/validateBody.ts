import type { RequestHandler } from 'express';
import type { AnySchema } from 'joi';
import { BadRequestError } from '../errors';

export const validateBody = (schema: AnySchema): RequestHandler => (req, _res, next) => {
  // Відхиляємо числові рядки замість автоматичного перетворення.
  const { error, value } = schema.validate(req.body, { convert: false });

  if (error) {
    return next(new BadRequestError(error.message));
  }

  req.body = value;
  next();
};
