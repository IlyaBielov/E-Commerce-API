import type { Request, Response } from 'express';
import type {
  AuthenticatedLocals,
  TokenUser,
} from '../types/authentication';
import type {
  UpdateUserBody,
  UpdateUserParams,
  UpdateUserPasswordBody,
  UpdateUserPasswordResponse,
  UpdateUserResponse,
} from '../types/user';

import { User } from '../models/User';
import { USER_ROLES } from '../enums/userRoles';
import { StatusCodes } from 'http-status-codes';
import * as CustomError from '../errors';
import { randomBytes } from 'node:crypto';
import { attachAccessCookieToResponse, checkPermissions, createTokenUser } from '../utils';
import { sendVerificationEmail } from '../utils/sendVerificationEmail';

const getAllUsers = async (_req: Request, res: Response) => {
  // Фільтр виключає адмінів зі списку, але не перевіряє права запитувача.
  const users = await User.find({ role: USER_ROLES.User });

  res.status(StatusCodes.OK).json({ users });
};

const getSingleUser = async (
  req: Request<{ id: string }>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new CustomError.NotFoundError(
      `No user with id : ${req.params.id}`
    );
  }

  checkPermissions(res.locals.user, user._id);

  res.status(StatusCodes.OK).json({ user });
};

const showCurrentUser = (
  _req: Request,
  res: Response<{ user: TokenUser }, AuthenticatedLocals>
) => {
  res.status(StatusCodes.OK).json({ user: res.locals.user });
};

const updateUser = async (
  req: Request<UpdateUserParams, UpdateUserResponse, UpdateUserBody>,
  res: Response<UpdateUserResponse, AuthenticatedLocals>
) => {
  const { email, name } = req.body;

  if (typeof email !== 'string' || !email || !name) {
    throw new CustomError.BadRequestError('Please provide all values');
  }

  const user = await User.findById(res.locals.user.userId);

  if (!user) {
    throw new CustomError.NotFoundError('User not found');
  }

  // Поточний email діє, доки користувач не підтвердить новий.
  let verificationToken: string | undefined;
  if (email !== user.email) {
    if (await User.exists({ email })) {
      throw new CustomError.BadRequestError('Email already exists');
    }
    verificationToken = user.pendingEmail === email && user.verificationToken
      ? user.verificationToken
      : randomBytes(40).toString('hex');
    user.pendingEmail = email;
    user.verificationToken = verificationToken;
  }

  user.name = name;

  await user.save();

  if (verificationToken) {
    await sendVerificationEmail({
      email,
      verificationToken,
      origin: process.env.FRONTEND_ORIGIN,
    });
  }

  const tokenUser = createTokenUser(user);

  // Оновлюємо дані профілю в access JWT і зберігаємо чинну refresh-cookie.
  attachAccessCookieToResponse({ res, user: tokenUser });

  const msg = verificationToken
    ? 'Check your new email to confirm the address change.'
    : undefined;
  res.status(StatusCodes.OK).json({ user: tokenUser, msg });
};

const updateUserPassword = async (
  req: Request<UpdateUserParams, UpdateUserPasswordResponse, UpdateUserPasswordBody>,
  res: Response<UpdateUserPasswordResponse, AuthenticatedLocals>
) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    throw new CustomError.BadRequestError(
      'Please provide both values'
    );
  }

  const user = await User.findById(res.locals.user.userId).select('+password');

  if (!user) {
    throw new CustomError.UnauthenticatedError('Invalid Credentials');
  }

  const isPasswordCorrect = await user.comparePassword(oldPassword);

  if (!isPasswordCorrect) {
    throw new CustomError.UnauthenticatedError('Invalid Credentials');
  }

  user.password = newPassword;

  await user.save();

  res.status(StatusCodes.OK).json({
    msg: 'Success! Password Updated.',
  });
};

export {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
};
