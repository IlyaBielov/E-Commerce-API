import { UnauthorizedError } from '../errors';
import { USER_ROLES } from '../types/roles';

import type { TokenUser } from '../types/auth';

// Pick описує лише поля, потрібні для перевірки ролі й власника.
export const checkPermissions = (
  requestUser: Pick<TokenUser, 'userId' | 'role'>,
  resourceUserId: string
) => {
  if (requestUser.role === USER_ROLES.Admin) return;

  if (requestUser.userId === resourceUserId) return;

  throw new UnauthorizedError('Not authorized to access this route');
};
