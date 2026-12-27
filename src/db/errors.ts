import mongoose from 'mongoose';
import { BadRequestError, NotFoundError } from '../shared/errors';

export const isDuplicateKey = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 11000;

// Деталі ODM залишаються у шарі доступу до даних.
export function mapDatabaseError(error: unknown): unknown {
  if (error instanceof mongoose.Error.DocumentNotFoundError) {
    return new NotFoundError('Resource no longer exists');
  }
  if (error instanceof mongoose.Error.ValidationError) {
    const message = Object.values(error.errors)
      .map(item => item.message)
      .join(',');
    return new BadRequestError(message);
  }
  if (error instanceof mongoose.Error.CastError) {
    return new NotFoundError(`No item found with id : ${String(error.value)}`);
  }
  if (error instanceof mongoose.mongo.MongoServerError && isDuplicateKey(error) && error.keyValue) {
    const fields = Object.keys(error.keyValue).join(',');
    return new BadRequestError(
      `Duplicate value entered for ${fields} field, please choose another value`
    );
  }
  return error;
}
