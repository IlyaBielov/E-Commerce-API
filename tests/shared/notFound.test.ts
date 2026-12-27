import { expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import notFound from '../../src/shared/middleware/notFound.middleware';

it('responds with 404 and stops processing an unknown route', () => {
  const dummyReq = {} as Request;
  const res = {
    // Як в Express, status() повертає res для наступного виклику send().
    status: jest.fn().mockReturnThis(),
    send: jest.fn(),
  };
  const next = jest.fn();

  notFound(dummyReq, res as unknown as Response, next);

  expect(res.status).toHaveBeenCalledWith(StatusCodes.NOT_FOUND);
  expect(res.send).toHaveBeenCalledTimes(1);
  expect(res.send).toHaveBeenCalledWith('Route does not exist');
  expect(next).not.toHaveBeenCalled();
});
