import { expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { StatusCodes as HTTP } from 'http-status-codes';
import mongoose from 'mongoose';
import { UnauthorizedError } from '../../errors';
import { errorHandlerMiddleware } from '../../middleware/error-handler';

const fallback = 'Something went wrong try again later';
const validation = new mongoose.Error.ValidationError();
validation.addError('name', new mongoose.Error.ValidatorError({ message: 'Name required' }));
validation.addError('price', new mongoose.Error.ValidatorError({ message: 'Invalid price' }));

it.each([
  { error: new UnauthorizedError('Denied'), status: HTTP.FORBIDDEN, msg: 'Denied' },
  { error: new Error('Failure'), status: HTTP.INTERNAL_SERVER_ERROR, msg: 'Failure' },
  { error: null, status: HTTP.INTERNAL_SERVER_ERROR, msg: fallback },
  { error: Object.assign(new Error(), { statusCode: 0 }), status: HTTP.INTERNAL_SERVER_ERROR, msg: fallback },
  { error: validation, status: HTTP.BAD_REQUEST, msg: 'Name required,Invalid price' },
  {
    error: Object.assign(new Error(), { code: 11000, keyValue: { email: 'test@example.com' } }),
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

  errorHandlerMiddleware(error, {} as Request, res as unknown as Response, next);

  expect(res.status).toHaveBeenCalledWith(status);
  expect(res.json).toHaveBeenCalledWith({ msg });
  expect(next).not.toHaveBeenCalled();
});
