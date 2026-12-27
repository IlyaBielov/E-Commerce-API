import { Router } from 'express';
import type { authenticateUser as authenticate } from '../auth/auth.middleware';
import { authorizePermissions } from '../../shared/middleware/authorize.middleware';
import { USER_ROLES } from '../../shared/types/roles';
import { validateBody } from '../../shared/middleware/validateBody.middleware';
import { updateUserPasswordSchema, updateUserSchema } from './user.dto';
import {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
} from './user.controller';

export function createUserRouter(authenticateUser: typeof authenticate) {
  const router = Router();

  router.get('/', authenticateUser, authorizePermissions(USER_ROLES.Admin), getAllUsers);
  router.get('/showMe', authenticateUser, showCurrentUser);
  router.patch('/updateUser', authenticateUser, validateBody(updateUserSchema), updateUser);
  router.patch(
    '/updateUserPassword',
    authenticateUser,
    validateBody(updateUserPasswordSchema),
    updateUserPassword
  );

  // Статичні шляхи реєструємо перед /:id.
  router.get('/:id', authenticateUser, getSingleUser);
  return router;
}
