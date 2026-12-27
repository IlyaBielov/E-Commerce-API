import { describe, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { USER_ROLES } from '../../src/shared/types/roles';
import { UnauthenticatedError, UnauthorizedError } from '../../src/shared/errors';
import { authorizePermissions } from '../../src/shared/middleware/authorize.middleware';
import type { AuthenticatedLocals } from '../../src/shared/types/auth';
import type { UserRole } from '../../src/shared/types/roles';

function createResponse(role?: UserRole) {
  const locals = role ? { user: { userId: '123', name: 'Ilya', role } } : {};
  return { locals } as Response<unknown, AuthenticatedLocals>;
}

describe('authorizePermissions', () => {
  // Dummy — роль користувача middleware читає з res.locals.
  const dummyReq = {} as Request;
  const adminOnly = authorizePermissions(USER_ROLES.Admin);

  it('allows an admin to continue on an admin-only route', () => {
    const res = createResponse(USER_ROLES.Admin);
    const next = jest.fn();

    adminOnly(dummyReq, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('allows a user matching the second permitted role', () => {
    const allowBoth = authorizePermissions(USER_ROLES.Admin, USER_ROLES.User);
    const res = createResponse(USER_ROLES.User);
    const next = jest.fn();

    allowBoth(dummyReq, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('denies a regular user access to an admin-only route', () => {
    const res = createResponse(USER_ROLES.User);
    const next = jest.fn();

    expect(() => adminOnly(dummyReq, res, next)).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects a request without an authenticated user', () => {
    const res = createResponse();
    const next = jest.fn();

    expect(() => adminOnly(dummyReq, res, next)).toThrow(UnauthenticatedError);
    expect(next).not.toHaveBeenCalled();
  });
});
