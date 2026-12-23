import { UnauthorizedError } from '../errors';
import { USER_ROLES } from '../enums/userRoles';

import type { Types } from 'mongoose';
import type { TokenUser } from '../types/authentication';

// Pick описує лише поля, потрібні для перевірки ролі й власника.
export const checkPermissions = (
  requestUser: Pick<TokenUser, 'userId' | 'role'>,
  resourceUserId: Types.ObjectId
) => {
  if (requestUser.role === USER_ROLES.Admin) return;

  if (requestUser.userId === resourceUserId.toString()) return;

  throw new UnauthorizedError(
    'Not authorized to access this route'
  );
};
