import { describe, expect, it } from '@jest/globals';
import { Types } from 'mongoose';
import { USER_ROLES } from '../../enums/userRoles';
import { UnauthorizedError } from '../../errors';
import { checkPermissions } from '../../utils/checkPermissions';

describe('checkPermissions', () => {
  it('allows an admin to access another user’s resource', () => {
    const admin = { userId: 'admin-id', role: USER_ROLES.Admin };
    // Dummy — для адміністратора власник ресурсу не має значення.
    const dummyOwnerId = new Types.ObjectId();

    expect(() => checkPermissions(admin, dummyOwnerId)).not.toThrow();
  });

  it('allows the owner when the token contains the ID as a string', () => {
    const ownerId = new Types.ObjectId();
    const owner = { userId: ownerId.toString(), role: USER_ROLES.User };

    expect(() => checkPermissions(owner, ownerId)).not.toThrow();
  });

  it('denies access to another user’s resource', () => {
    const ownerId = new Types.ObjectId();
    const user = { userId: new Types.ObjectId().toString(), role: USER_ROLES.User };

    expect(() => checkPermissions(user, ownerId)).toThrow(UnauthorizedError);
  });
});
