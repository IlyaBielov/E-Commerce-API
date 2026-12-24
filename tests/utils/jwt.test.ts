import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import express, { type CookieOptions, type Response } from 'express';
import { USER_ROLES } from '../../enums/userRoles';
import {
  attachAccessCookieToResponse,
  attachCookiesToResponse,
  createJWT,
  isTokenValid,
  readToken,
} from '../../utils';

const user = { userId: '123', name: 'Ilya', role: USER_ROLES.User };
const refreshToken = 'test-session';
const day = 24 * 60 * 60 * 1000;

beforeEach(() => {
  // Тести не залежать від секрету та строку дії JWT у .env.
  jest.replaceProperty(process, 'env', {
    ...process.env,
    JWT_SECRET: 'test-only-secret',
    JWT_LIFETIME: '1h',
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('signs and verifies an access token with the configured lifetime', () => {
  const token = createJWT({ payload: { type: 'access', user } });
  const payload = isTokenValid({ token });

  expect(payload).toMatchObject({ type: 'access', user });
  if (typeof payload === 'string') throw new Error('Expected a JWT payload object');
  expect(payload.exp).toBe(Number(payload.iat) + 3600);
});

describe('readToken', () => {
  it('reads a valid access token', () => {
    const token = createJWT({ payload: { type: 'access', user } });

    expect(readToken(token, 'access')).toEqual({ type: 'access', user });
  });

  it('keeps access and refresh tokens separate', () => {
    const access = createJWT({ payload: { type: 'access', user } });
    const refresh = createJWT({ payload: { type: 'refresh', user, refreshToken } });

    expect(readToken(access, 'refresh')).toBeNull();
    expect(readToken(refresh, 'access')).toBeNull();
  });

  it('rejects an expired token without waiting for a timer', () => {
    const token = createJWT({ payload: { type: 'access', user }, expiresIn: -1 });

    expect(readToken(token, 'access')).toBeNull();
  });

  it.each([undefined, '', 'invalid'])('rejects invalid input %p', (token) => {
    expect(readToken(token, 'access')).toBeNull();
  });
});

function createResponse() {
  // Express підписує cookies як завжди. Підміняємо лише запис HTTP-заголовка.
  const res: Response = Object.create(express.response);
  Object.assign(res, { req: { secret: process.env.JWT_SECRET }, append: jest.fn() });
  // Express має кілька сигнатур cookie. Для Jest уточнюємо варіант з опціями.
  const target: { cookie(name: string, token: string, options: CookieOptions): Response } = res;
  return { res, cookieSpy: jest.spyOn(target, 'cookie') };
}

describe('session cookies', () => {
  const options = { httpOnly: true, signed: true, secure: process.env.NODE_ENV === 'production' };

  it('sets only the access cookie when renewing access', () => {
    const { res, cookieSpy } = createResponse();

    attachAccessCookieToResponse({ res, user });

    expect(cookieSpy).toHaveBeenCalledTimes(1);
    expect(cookieSpy).toHaveBeenCalledWith('accessToken', expect.any(String), {
      ...options,
      maxAge: day,
    });
  });

  it('sets both cookies with matching tokens and lifetimes at sign-in', () => {
    const { res, cookieSpy } = createResponse();

    attachCookiesToResponse({ res, user, refreshToken });

    expect(cookieSpy).toHaveBeenCalledTimes(2);
    expect(cookieSpy).toHaveBeenCalledWith('accessToken', expect.any(String), {
      ...options,
      maxAge: day,
    });
    expect(cookieSpy).toHaveBeenCalledWith('refreshToken', expect.any(String), {
      ...options,
      maxAge: 30 * day,
    });

    // Знаходимо JWT за назвою cookie незалежно від порядку викликів.
    const cookies = new Map(cookieSpy.mock.calls.map(([name, token]) => [name, token]));
    expect(readToken(cookies.get('accessToken'), 'access')).toEqual({ type: 'access', user });
    expect(readToken(cookies.get('refreshToken'), 'refresh')).toEqual({
      type: 'refresh',
      user,
      refreshToken,
    });
  });
});

it('rejects signed tokens with an invalid user or missing session value', () => {
  const access = createJWT({ payload: { type: 'access', user: { ...user, userId: '' } } });
  const refresh = createJWT({ payload: { type: 'refresh', user, refreshToken: '' } });
  expect(readToken(access, 'access')).toBeNull();
  expect(readToken(refresh, 'refresh')).toBeNull();
});

it('requires a secret to sign tokens', () => {
  delete process.env.JWT_SECRET;
  expect(() => createJWT({ payload: { type: 'access', user } })).toThrow('JWT_SECRET is required');
});
