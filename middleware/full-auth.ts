import type { NextFunction, Request, Response } from 'express';
import * as CustomError from '../errors';
import type { AuthenticatedLocals } from '../types/authentication';
import type { UserRole } from '../types/user';
import { readToken } from '../utils/jwt';

const authenticateUser = async (
  req: Request,
  res: Response<unknown, AuthenticatedLocals>,
  next: NextFunction
) => {
  let token: unknown;
  // check header
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }
  // check cookies
  else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  const access = readToken(token, 'access');
  if (!access) {
    throw new CustomError.UnauthenticatedError('Authentication invalid');
  }

  res.locals.user = access.user;
  next();
};

const authorizeRoles = (...roles: UserRole[]) => {
  return (_req: Request, res: Response<unknown, AuthenticatedLocals>, next: NextFunction) => {
    if (!res.locals.user) {
      throw new CustomError.UnauthenticatedError('Authentication invalid');
    }

    if (!roles.includes(res.locals.user.role)) {
      throw new CustomError.UnauthorizedError(
        'Unauthorized to access this route'
      );
    }
    next();
  };
};

export { authenticateUser, authorizeRoles };
