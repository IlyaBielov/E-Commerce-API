import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { USER_ROLES } from '../../enums/userRoles';
import { UnauthenticatedError } from '../../errors';
import type { AuthenticatedLocals } from '../../types/authentication';
import { createJWT, readToken } from '../../utils/jwt';

const id = new Types.ObjectId();
const user = { userId: id.toString(), name: 'Ilya', role: USER_ROLES.User };
const dbUser = { _id: id, name: 'Updated', role: USER_ROLES.Admin, isVerified: true };
const sessionKey = 'test-session';

// Підміняємо тільки запити до MongoDB. JWT створюємо та перевіряємо реально.
type SessionFilter = { user: string; refreshToken: string; isValid: boolean };
const exists = jest.fn<(filter: SessionFilter) => Promise<{ _id: Types.ObjectId } | null>>();
const findById = jest.fn<(userId: string) => Promise<typeof dbUser | null>>();
jest.doMock('../../models/Token', () => ({ Token: { exists } }));
jest.doMock('../../models/User', () => ({ User: { findById } }));

const { authenticateUser } = jest.requireActual<typeof import('../../middleware/authentication')>(
  '../../middleware/authentication'
);

function setup(signedCookies?: Record<string, string>) {
  const req = { signedCookies } as Request;
  const cookie = jest.fn();
  const res = { locals: {}, cookie } as unknown as Response<unknown, AuthenticatedLocals>;
  const next = jest.fn();
  return { req, res, cookie, next };
}

function createRefreshToken() {
  return createJWT({ payload: { type: 'refresh', user, refreshToken: sessionKey } });
}

beforeEach(() => {
  jest.replaceProperty(process, 'env', {
    ...process.env,
    JWT_SECRET: 'test-only-secret',
    JWT_LIFETIME: '1h',
  });
  exists.mockReset();
  findById.mockReset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('authenticateUser', () => {
  it('accepts a valid access token without querying MongoDB', async () => {
    const accessToken = createJWT({ payload: { type: 'access', user } });
    const { req, res, next, cookie } = setup({ accessToken });

    await authenticateUser(req, res, next);

    expect(res.locals.user).toEqual(user);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
    expect(exists).not.toHaveBeenCalled();
    expect(findById).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
  });

  it.each([undefined, { accessToken: 'invalid', refreshToken: 'invalid' }])(
    'rejects missing or invalid signed cookies: %p',
    async (cookies) => {
      const { req, res, next, cookie } = setup(cookies);

      await expect(authenticateUser(req, res, next)).rejects.toThrow(UnauthenticatedError);

      expect(exists).not.toHaveBeenCalled();
      expect(findById).not.toHaveBeenCalled();
      expect(cookie).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    }
  );

  it('renews expired access using the current name and role from MongoDB', async () => {
    const accessToken = createJWT({ payload: { type: 'access', user }, expiresIn: -1 });
    const { req, res, next, cookie } = setup({ accessToken, refreshToken: createRefreshToken() });
    exists.mockResolvedValueOnce({ _id: new Types.ObjectId() });
    findById.mockResolvedValueOnce(dbUser);

    await authenticateUser(req, res, next);

    expect(exists).toHaveBeenCalledWith({
      user: user.userId,
      refreshToken: sessionKey,
      isValid: true,
    });
    expect(findById).toHaveBeenCalledWith(user.userId);
    const currentUser = { userId: user.userId, name: dbUser.name, role: dbUser.role };
    expect(res.locals.user).toEqual(currentUser);
    expect(cookie).toHaveBeenCalledTimes(1);
    expect(cookie).toHaveBeenCalledWith('accessToken', expect.any(String), expect.any(Object));
    expect(readToken(cookie.mock.calls[0][1], 'access')).toEqual({ type: 'access', user: currentUser });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('stops before loading the user when the session is no longer valid', async () => {
    const { req, res, next, cookie } = setup({ refreshToken: createRefreshToken() });
    exists.mockResolvedValueOnce(null);

    await expect(authenticateUser(req, res, next)).rejects.toThrow(UnauthenticatedError);

    expect(exists).toHaveBeenCalledTimes(1);
    expect(findById).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it.each([null, { ...dbUser, isVerified: false }])(
    'rejects a missing or unverified account: %p',
    async (account) => {
      const { req, res, next, cookie } = setup({ refreshToken: createRefreshToken() });
      exists.mockResolvedValueOnce({ _id: new Types.ObjectId() });
      findById.mockResolvedValueOnce(account);

      await expect(authenticateUser(req, res, next)).rejects.toThrow(UnauthenticatedError);

      expect(findById).toHaveBeenCalledWith(user.userId);
      expect(res.locals.user).toBeUndefined();
      expect(cookie).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    }
  );
});
