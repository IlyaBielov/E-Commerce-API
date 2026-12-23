import type { CookieOptions, Response } from 'express';
import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { USER_ROLES } from '../enums/userRoles';
import type { TokenUser } from '../types/authentication';

type AccessTokenPayload = { type: 'access'; user: TokenUser };
type RefreshTokenPayload = { type: 'refresh'; user: TokenUser; refreshToken: string };
type SessionTokenPayload = AccessTokenPayload | RefreshTokenPayload;

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required');
  return secret;
};

export const createJWT = ({
  payload,
  // jsonwebtoken перевіряє формат строку дії під час підписання.
  expiresIn = process.env.JWT_LIFETIME as SignOptions['expiresIn'],
}: {
  payload: SessionTokenPayload;
  expiresIn?: SignOptions['expiresIn'];
}): string => {
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
};

// verify повертає дані JWT або кидає помилку, якщо токен недійсний.
export const isTokenValid = ({ token }: { token: string }): string | JwtPayload => {
  return jwt.verify(token, getJwtSecret());
};

const oneDay = 24 * 60 * 60 * 1000;
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  signed: true,
};

export const attachAccessCookieToResponse = ({
  res,
  user,
}: { res: Response; user: TokenUser }): void => {
  const accessTokenJWT = createJWT({
    payload: { type: 'access', user },
    expiresIn: '1d',
  });

  res.cookie('accessToken', accessTokenJWT, {
    ...cookieOptions,
    maxAge: oneDay,
  });
};

export const attachCookiesToResponse = ({
  res,
  user,
  refreshToken,
}: { res: Response; user: TokenUser; refreshToken: string }): void => {
  const refreshTokenJWT = createJWT({
    payload: { type: 'refresh', user, refreshToken },
    expiresIn: '30d',
  });
  attachAccessCookieToResponse({ res, user });
  res.cookie('refreshToken', refreshTokenJWT, {
    ...cookieOptions,
    maxAge: 30 * oneDay,
  });
};

const isTokenUser = (user: unknown): user is TokenUser => (
  typeof user === 'object' &&
  user !== null &&
  'userId' in user &&
  typeof user.userId === 'string' &&
  user.userId.length > 0 &&
  'name' in user &&
  typeof user.name === 'string' &&
  'role' in user &&
  (user.role === USER_ROLES.Admin || user.role === USER_ROLES.User)
);

export function readToken(token: unknown, expectedType: 'access'): AccessTokenPayload | null;
export function readToken(token: unknown, expectedType: 'refresh'): RefreshTokenPayload | null;
export function readToken(
  token: unknown,
  expectedType: SessionTokenPayload['type']
): SessionTokenPayload | null {
  if (typeof token !== 'string' || !token) return null;

  try {
    const payload = isTokenValid({ token });
    // Тип у payload визначає, для чого сервер може використати цей JWT.
    if (typeof payload === 'string' || payload.type !== expectedType) return null;

    const user: unknown = payload.user;
    if (!isTokenUser(user)) return null;

    if (expectedType === 'access') return { type: expectedType, user };

    const refreshToken: unknown = payload.refreshToken;
    if (typeof refreshToken !== 'string' || !refreshToken) return null;
    return { type: expectedType, user, refreshToken };
  } catch {
    return null;
  }
}
