import type { NextFunction, Request, Response } from 'express';
import { UnauthenticatedError, UnauthorizedError } from '../errors';
import { Token } from '../models/Token';
import { User } from '../models/User';
import type { AuthenticatedLocals } from '../types/authentication';
import type { UserRole } from '../types/user';

import {
  createTokenUser,
  attachAccessCookieToResponse,
  readToken,
} from '../utils';

const authenticateUser = async (
  req: Request,
  res: Response<unknown, AuthenticatedLocals>,
  next: NextFunction
) => {
  const { accessToken, refreshToken } = req.signedCookies ?? {};

  const access = readToken(accessToken, 'access');
  if (access) {
    res.locals.user = access.user;
    return next();
  }

  const refresh = readToken(refreshToken, 'refresh');
  if (!refresh) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  const session = await Token.exists({
    user: refresh.user.userId,
    refreshToken: refresh.refreshToken,
    isValid: true,
  });

  if (!session) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  const user = await User.findById(refresh.user.userId);
  if (!user?.isVerified) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  res.locals.user = createTokenUser(user);
  attachAccessCookieToResponse({ res, user: res.locals.user });
  next();
};

const authorizePermissions = (...roles: UserRole[]) => (
  _req: Request,
  res: Response<unknown, AuthenticatedLocals>,
  next: NextFunction
) => {
  if (!res.locals.user) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  if (!roles.includes(res.locals.user.role)) {
    throw new UnauthorizedError('Unauthorized to access this route');
  }

  next();
};

export { authenticateUser, authorizePermissions };
