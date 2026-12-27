import type { NextFunction, Request, Response } from 'express';
import { UnauthenticatedError, UnauthorizedError } from '../errors';
import type { AuthenticatedLocals } from '../types/auth';
import type { UserRole } from '../types/roles';

export const authorizePermissions =
  (...roles: UserRole[]) =>
  (_req: Request, res: Response<unknown, AuthenticatedLocals>, next: NextFunction) => {
    if (!res.locals.user) {
      throw new UnauthenticatedError('Authentication Invalid');
    }

    if (!roles.includes(res.locals.user.role)) {
      throw new UnauthorizedError('Unauthorized to access this route');
    }

    next();
  };
