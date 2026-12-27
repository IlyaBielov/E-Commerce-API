import { describe, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { z } from 'zod';
import { BadRequestError } from '../../src/shared/errors';
import { validateBody } from '../../src/shared/middleware/validateBody.middleware';
import { updateReviewSchema } from '../../src/modules/reviews/review.dto';

describe('validateBody', () => {
  // Dummy — цей middleware передає керування через next і не використовує res.
  const dummyRes = {} as Response;
  const validateReview = validateBody(updateReviewSchema);

  it('calls next without arguments for a valid review update', () => {
    const req = { body: { rating: 5 } } as Request;
    const next = jest.fn();

    validateReview(req, dummyRes, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('passes the validated body with Zod defaults to the next handler', () => {
    const schema = z.object({ page: z.number().default(1) });
    const req = { body: {} } as Request;
    const next = jest.fn(() => {
      expect(req.body).toEqual({ page: 1 });
    });

    validateBody(schema)(req, dummyRes, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it.each([
    { rating: '5' }, // Zod без coerce забороняє перетворення рядка на число.
    { rating: 6 },
    {},
  ])('passes a bad request error to next for %p', body => {
    const req = { body } as Request;
    const next = jest.fn();

    validateReview(req, dummyRes, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(expect.any(BadRequestError));
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: StatusCodes.BAD_REQUEST })
    );
  });
});
