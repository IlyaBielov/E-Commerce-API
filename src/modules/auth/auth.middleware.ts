import type { NextFunction, Request, Response } from 'express';
import { UnauthenticatedError } from '../../shared/errors';
import { repositories } from '../../services';
import type { AuthenticatedLocals } from '../../shared/types/auth';

import {
  createTokenUser,
  attachAccessCookieToResponse,
  readToken,
  sessionIdFor,
} from '../../shared/utils';

export const authenticateUser = async (
  req: Request,
  res: Response<unknown, AuthenticatedLocals>,
  next: NextFunction
) => {
  const { accessToken, refreshToken } = req.signedCookies ?? {};

  const payload = readToken(accessToken, 'access') ?? readToken(refreshToken, 'refresh');
  if (!payload) throw new UnauthenticatedError('Authentication Invalid');

  const session = await repositories.tokens.findActive(payload.user.userId);
  if (!session) throw new UnauthenticatedError('Authentication Invalid');

  const sessionId = sessionIdFor(session.refreshToken);
  const matches =
    payload.type === 'access'
      ? payload.sessionId === sessionId
      : payload.refreshToken === session.refreshToken;
  if (!matches) throw new UnauthenticatedError('Authentication Invalid');

  const user = await repositories.users.findById(payload.user.userId);
  if (!user?.isVerified) throw new UnauthenticatedError('Authentication Invalid');

  res.locals.user = createTokenUser(user);
  res.locals.sessionId = sessionId;
  if (payload.type === 'refresh') {
    attachAccessCookieToResponse({ res, user: res.locals.user, sessionId });
  }
  next();
};
