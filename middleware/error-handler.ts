import type { ErrorRequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';
import mongoose from 'mongoose';

const errorHandlerMiddleware: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  const error = err instanceof Error ? err : new Error('Something went wrong try again later');

  let statusCode = 'statusCode' in error && typeof error.statusCode === 'number'
    ? error.statusCode || StatusCodes.INTERNAL_SERVER_ERROR
    : StatusCodes.INTERNAL_SERVER_ERROR;

  let msg = error.message || 'Something went wrong try again later';

  if (error instanceof mongoose.Error.ValidationError) {
    msg = Object.values(error.errors)
      .map(item => item.message)
      .join(',');

    statusCode = StatusCodes.BAD_REQUEST;
  }

  if (
    'code' in error && error.code === 11000 &&
    'keyValue' in error && typeof error.keyValue === 'object' && error.keyValue !== null
  ) {
    msg = `Duplicate value entered for ${Object.keys(error.keyValue)} field, please choose another value`;

    statusCode = StatusCodes.BAD_REQUEST;
  }

  if (error instanceof mongoose.Error.CastError) {
    msg = `No item found with id : ${String(error.value)}`;

    statusCode = StatusCodes.NOT_FOUND;
  }

  res.status(statusCode).json({ msg });
};

export { errorHandlerMiddleware };
