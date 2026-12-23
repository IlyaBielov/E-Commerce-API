import type { Types } from 'mongoose';
import type { UserRole } from './user';

export type TokenUserSource = {
  _id: Types.ObjectId;
  name: string;
  role: UserRole;
};

export type TokenUser = {
  userId: string;
  name: string;
  role: UserRole;
};

export type AuthenticatedLocals = {
  user: TokenUser;
};

export type RegisterBody = {
  name: string;
  email: string;
  password: string;
};

export type LoginBody = {
  email: string;
  password: string;
};

export type VerifyEmailBody = {
  email: string;
  verificationToken: string;
};

export type ForgotPasswordBody = {
  email: string;
};

export type ResetPasswordBody = {
  email: string;
  token: string;
  password: string;
};
