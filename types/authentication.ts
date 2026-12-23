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
