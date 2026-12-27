import { withApiId } from '../../shared/presentation';
import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { AuthenticatedLocals, TokenUser } from '../../shared/types/auth';
import type { UpdateUserBody, UpdateUserPasswordBody } from './user.dto';
import type {
  UpdateUserParams,
  UpdateUserPasswordResponse,
  UpdateUserResponse,
} from './user.types';
import { attachAccessCookieToResponse, clearSessionCookies } from '../../shared/utils';
import { userService } from '../../services';

export const getAllUsers = async (_req: Request, res: Response) => {
  const users = await userService.getAllUsers();
  res.status(StatusCodes.OK).json({ users: users.map(withApiId) });
};

export const getSingleUser = async (
  req: Request<{ id: string }>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const user = await userService.getSingleUser(req.params.id, res.locals.user);
  res.status(StatusCodes.OK).json({ user: withApiId(user) });
};

export const showCurrentUser = (
  _req: Request,
  res: Response<{ user: TokenUser }, AuthenticatedLocals>
) => {
  res.status(StatusCodes.OK).json({ user: res.locals.user });
};

export const updateUser = async (
  req: Request<UpdateUserParams, UpdateUserResponse, UpdateUserBody>,
  res: Response<UpdateUserResponse, AuthenticatedLocals>
) => {
  const { user, verificationSent } = await userService.updateUser(req.body, res.locals.user.userId);
  // Оновлюємо дані профілю в access JWT і зберігаємо чинну refresh-cookie.
  attachAccessCookieToResponse({ res, user, sessionId: res.locals.sessionId });

  const msg = verificationSent ? 'Check your new email to confirm the address change.' : undefined;
  res.status(StatusCodes.OK).json({ user, msg });
};

export const updateUserPassword = async (
  req: Request<UpdateUserParams, UpdateUserPasswordResponse, UpdateUserPasswordBody>,
  res: Response<UpdateUserPasswordResponse, AuthenticatedLocals>
) => {
  await userService.updateUserPassword(req.body, res.locals.user.userId);
  clearSessionCookies(res);
  res.status(StatusCodes.OK).json({
    msg: 'Success! Password Updated.',
  });
};
