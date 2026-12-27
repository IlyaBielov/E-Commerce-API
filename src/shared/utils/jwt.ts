import { createHash } from 'node:crypto';
import { env, sessionConfig } from '../../config/env';
import type { CookieOptions, Response } from 'express';
import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import type { TokenUser } from '../types/auth';
import {
  accessTokenSchema,
  refreshTokenSchema,
  type SessionTokenPayload,
} from '../validation/tokens';

export const createJWT = ({
  payload,
  expiresIn = sessionConfig.accessSeconds,
}: {
  payload: SessionTokenPayload;
  expiresIn?: SignOptions['expiresIn'];
}): string => {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn });
};

// verify повертає дані JWT або кидає помилку, якщо токен недійсний.
export const isTokenValid = ({ token }: { token: string }): string | JwtPayload => {
  return jwt.verify(token, env.JWT_SECRET);
};

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: sessionConfig.secure,
  signed: true,
};

// Access JWT посилається на сесію без розкриття її refresh-ключа.
export const sessionIdFor = (key: string) => createHash('sha256').update(key).digest('hex');

export const clearSessionCookies = (res: Response) => {
  res.set('Cache-Control', 'no-store');
  for (const name of ['token', 'accessToken', 'refreshToken']) {
    res.clearCookie(name, { httpOnly: true, secure: sessionConfig.secure });
  }
};

export const attachAccessCookieToResponse = ({
  res,
  user,
  sessionId,
}: {
  res: Response;
  user: TokenUser;
  sessionId: string;
}): void => {
  const accessTokenJWT = createJWT({
    payload: { type: 'access', user, sessionId },
  });

  res.cookie('accessToken', accessTokenJWT, {
    ...cookieOptions,
    maxAge: sessionConfig.accessSeconds * 1000,
  });
};

export const attachCookiesToResponse = ({
  res,
  user,
  refreshToken,
}: {
  res: Response;
  user: TokenUser;
  refreshToken: string;
}): void => {
  const refreshTokenJWT = createJWT({
    payload: { type: 'refresh', user, refreshToken },
    expiresIn: sessionConfig.refreshSeconds,
  });
  attachAccessCookieToResponse({ res, user, sessionId: sessionIdFor(refreshToken) });
  res.cookie('refreshToken', refreshTokenJWT, {
    ...cookieOptions,
    maxAge: sessionConfig.refreshSeconds * 1000,
  });
};

export const readToken = (
  token: unknown,
  expectedType: 'access' | 'refresh'
): SessionTokenPayload | null => {
  if (typeof token !== 'string' || !token) return null;

  try {
    const payload = isTokenValid({ token });
    const schema = expectedType === 'access' ? accessTokenSchema : refreshTokenSchema;
    return schema.parse(payload);
  } catch {
    return null;
  }
};
