import { expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { StatusCodes as HTTP } from 'http-status-codes';
import mongoose from 'mongoose';
import { UnauthorizedError } from '../../src/shared/errors';
import { errorHandlerMiddleware } from '../../src/shared/middleware/errorHandler.middleware';

const fallback = 'Something went wrong try again later';
const validation = new mongoose.Error.ValidationError();
validation.addError('name', new mongoose.Error.ValidatorError({ message: 'Name required' }));
validation.addError('price', new mongoose.Error.ValidatorError({ message: 'Invalid price' }));

it.each([
  { error: new UnauthorizedError('Denied'), status: HTTP.FORBIDDEN, msg: 'Denied' },
  { error: new Error('Failure'), status: HTTP.INTERNAL_SERVER_ERROR, msg: fallback },
  { error: null, status: HTTP.INTERNAL_SERVER_ERROR, msg: fallback },
  {
    error: Object.assign(new Error(), { statusCode: 0 }),
    status: HTTP.INTERNAL_SERVER_ERROR,
    msg: fallback,
  },
  {
    error: new mongoose.Error.DocumentNotFoundError('Item'),
    status: HTTP.NOT_FOUND,
    msg: 'Resource no longer exists',
  },
  { error: validation, status: HTTP.BAD_REQUEST, msg: 'Name required,Invalid price' },
  {
    error: new mongoose.mongo.MongoServerError({
      message: 'Duplicate',
      code: 11000,
      keyValue: { email: 'test@example.com' },
    }),
    status: HTTP.BAD_REQUEST,
    msg: 'Duplicate value entered for email field, please choose another value',
  },
  {
    error: new mongoose.Error.CastError('ObjectId', 'invalid', '_id'),
    status: HTTP.NOT_FOUND,
    msg: 'No item found with id : invalid',
  },
])('returns $status with "$msg" (case $#)', ({ error, status, msg }) => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});

  errorHandlerMiddleware(error, {} as Request, res as unknown as Response, next);

  expect(res.status).toHaveBeenCalledWith(status);
  expect(res.json).toHaveBeenCalledWith({ msg });
  expect(next).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledTimes(status === 500 ? 1 : 0);
  log.mockRestore();
});

it('delegates to Express after the response has started', () => {
  const error = new Error('stream interrupted');
  const next = jest.fn();
  errorHandlerMiddleware(error, {} as Request, { headersSent: true } as Response, next);
  expect(next).toHaveBeenCalledWith(error);
});
