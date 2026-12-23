import { Router } from 'express';
import { authenticateUser, authorizePermissions } from '../middleware/authentication';
import { USER_ROLES } from '../enums/userRoles';
import { validateBody } from '../middleware/validateBody';
import { updateUserPasswordSchema, updateUserSchema } from '../validators/user';
import {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
} from '../controllers/userController';

export const userRouter = Router();

userRouter
  .route('/')
  .get(authenticateUser, authorizePermissions(USER_ROLES.Admin), getAllUsers);

userRouter
  .route('/showMe')
  .get(authenticateUser, showCurrentUser);

userRouter
  .route('/updateUser')
  .patch(authenticateUser, validateBody(updateUserSchema), updateUser);

userRouter
  .route('/updateUserPassword')
  .patch(authenticateUser, validateBody(updateUserPasswordSchema), updateUserPassword);

// Статичні шляхи на кшталт /showMe оголошуємо вище, щоб вони не стали id.
userRouter
  .route('/:id')
  .get(authenticateUser, getSingleUser);
