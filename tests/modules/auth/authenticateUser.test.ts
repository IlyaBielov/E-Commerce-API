import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { USER_ROLES } from '../../../src/shared/types/roles';
import { UnauthenticatedError } from '../../../src/shared/errors';
import type { AuthenticatedLocals } from '../../../src/shared/types/auth';
import { createJWT, readToken, sessionIdFor } from '../../../src/shared/utils/jwt';

const id = new Types.ObjectId();
const user = { userId: id.toString(), name: 'Ilya', role: USER_ROLES.User };
const dbUser = { id: id.toString(), name: 'Updated', role: USER_ROLES.Admin, isVerified: true };
const sessionKey = 'test-session';
const sessionId = sessionIdFor(sessionKey);

// Підміняємо тільки запити до MongoDB. JWT створюємо та перевіряємо реально.

const findActive = jest.fn<(id: string) => Promise<{ refreshToken: string } | null>>();
const findById = jest.fn<(userId: string) => Promise<typeof dbUser | null>>();
jest.doMock('../../../src/services', () => ({
  repositories: { tokens: { findActive }, users: { findById } },
}));
const { authenticateUser } = jest.requireActual<
  typeof import('../../../src/modules/auth/auth.middleware')
>('../../../src/modules/auth/auth.middleware');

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
  findActive.mockReset();
  findById.mockReset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('authenticateUser', () => {
  it('checks the current session before accepting access', async () => {
    const accessToken = createJWT({ payload: { type: 'access', sessionId, user } });
    const { req, res, next, cookie } = setup({ accessToken });
    findActive.mockResolvedValueOnce({ refreshToken: sessionKey });
    findById.mockResolvedValueOnce(dbUser);

    await authenticateUser(req, res, next);

    expect(res.locals.user).toEqual({ ...user, name: dbUser.name, role: dbUser.role });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
    expect(findActive).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith(user.userId);
    expect(cookie).not.toHaveBeenCalled();
  });

  it.each([undefined, { accessToken: 'invalid', refreshToken: 'invalid' }])(
    'rejects missing or invalid signed cookies: %p',
    async cookies => {
      const { req, res, next, cookie } = setup(cookies);

      await expect(authenticateUser(req, res, next)).rejects.toThrow(UnauthenticatedError);

      expect(findActive).not.toHaveBeenCalled();
      expect(findById).not.toHaveBeenCalled();
      expect(cookie).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    }
  );

  it('renews expired access using the current name and role from MongoDB', async () => {
    const accessToken = createJWT({ payload: { type: 'access', sessionId, user }, expiresIn: -1 });
    const { req, res, next, cookie } = setup({ accessToken, refreshToken: createRefreshToken() });
    findActive.mockResolvedValueOnce({ refreshToken: sessionKey });
    findById.mockResolvedValueOnce(dbUser);

    await authenticateUser(req, res, next);

    expect(findActive).toHaveBeenCalledWith(user.userId);
    expect(findById).toHaveBeenCalledWith(user.userId);
    const currentUser = { userId: user.userId, name: dbUser.name, role: dbUser.role };
    expect(res.locals.user).toEqual(currentUser);
    expect(cookie).toHaveBeenCalledTimes(1);
    expect(cookie).toHaveBeenCalledWith('accessToken', expect.any(String), expect.any(Object));
    expect(readToken(cookie.mock.calls[0][1], 'access')).toEqual({
      type: 'access',
      sessionId,
      user: currentUser,
    });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('stops before loading the user when the session is no longer valid', async () => {
    const { req, res, next, cookie } = setup({ refreshToken: createRefreshToken() });
    findActive.mockResolvedValueOnce(null);

    await expect(authenticateUser(req, res, next)).rejects.toThrow(UnauthenticatedError);

    expect(findActive).toHaveBeenCalledTimes(1);
    expect(findById).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it.each([null, { ...dbUser, isVerified: false }])(
    'rejects a missing or unverified account: %p',
    async account => {
      const { req, res, next, cookie } = setup({ refreshToken: createRefreshToken() });
      findActive.mockResolvedValueOnce({ refreshToken: sessionKey });
      findById.mockResolvedValueOnce(account);

      await expect(authenticateUser(req, res, next)).rejects.toThrow(UnauthenticatedError);

      expect(findById).toHaveBeenCalledWith(user.userId);
      expect(res.locals.user).toBeUndefined();
      expect(cookie).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    }
  );
});
