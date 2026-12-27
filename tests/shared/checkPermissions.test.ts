import { describe, expect, it } from '@jest/globals';
import { USER_ROLES } from '../../src/shared/types/roles';
import { UnauthorizedError } from '../../src/shared/errors';
import { checkPermissions } from '../../src/shared/utils';

describe('checkPermissions', () => {
  it('allows an admin to access another user’s resource', () => {
    const admin = { userId: 'admin-id', role: USER_ROLES.Admin };
    // Dummy — для адміністратора власник ресурсу не має значення.
    const dummyOwnerId = 'owner';

    expect(() => checkPermissions(admin, dummyOwnerId)).not.toThrow();
  });

  it('allows the owner when the token contains the ID as a string', () => {
    const ownerId = 'owner';
    const owner = { userId: ownerId, role: USER_ROLES.User };

    expect(() => checkPermissions(owner, ownerId)).not.toThrow();
  });

  it('denies access to another user’s resource', () => {
    const ownerId = 'owner';
    const user = { userId: 'other', role: USER_ROLES.User };

    expect(() => checkPermissions(user, ownerId)).toThrow(UnauthorizedError);
  });
});
