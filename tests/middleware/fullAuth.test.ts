import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { USER_ROLES } from '../../enums/userRoles';
import { UnauthenticatedError, UnauthorizedError } from '../../errors';
import { authenticateUser, authorizeRoles } from '../../middleware/full-auth';
import type { AuthenticatedLocals } from '../../types/authentication';
import { createJWT } from '../../utils/jwt';

// Альтернативний middleware із курсу. Поточні маршрути використовують authentication.ts.
const user = { name: 'Ilya', role: USER_ROLES.User, userId: '123' };

beforeEach(() => {
  jest.replaceProperty(process, 'env', { ...process.env, JWT_SECRET: 'test-only-secret' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it.each(['header', 'cookie'])('accepts an access token from the %s', async source => {
  const token = createJWT({ payload: { type: 'access', user }, expiresIn: '1h' });
  const req = source === 'header'
    ? { headers: { authorization: 'Bearer ' + token }, cookies: { token: 'ignored' } }
    : { headers: {}, cookies: { token } };
  const res = { locals: {} } as Response<unknown, AuthenticatedLocals>;
  const next = jest.fn();
  await authenticateUser(req as unknown as Request, res, next);
  expect(res.locals.user).toEqual(user);
  expect(next).toHaveBeenCalledTimes(1);
});

it('rejects requests without credentials or a current user', async () => {
  const req = { headers: {} } as Request;
  const res = { locals: {} } as Response<unknown, AuthenticatedLocals>;
  const next = jest.fn();
  await expect(authenticateUser(req, res, next)).rejects.toThrow(UnauthenticatedError);
  expect(() => authorizeRoles(USER_ROLES.Admin)(req, res, next)).toThrow(UnauthenticatedError);
  expect(next).not.toHaveBeenCalled();
});

it('only continues for an allowed role', () => {
  const res = { locals: { user } } as Response<unknown, AuthenticatedLocals>;
  const next = jest.fn();
  expect(() => authorizeRoles(USER_ROLES.Admin)({} as Request, res, next)).toThrow(UnauthorizedError);
  expect(next).not.toHaveBeenCalled();
  authorizeRoles(USER_ROLES.User)({} as Request, res, next);
  expect(next).toHaveBeenCalledTimes(1);
});
