import type { USER_ROLES } from '../enums/userRoles';
import type { TokenUser } from './authentication';

// Беремо об'єднання значень ролей за всіма ключами об'єкта.
export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export type UpdateUserParams = Record<string, never>;

export type UpdateUserBody = {
  name: string;
  email: string;
};

export type UpdateUserResponse = {
  user: TokenUser;
  msg?: string;
};

export type UpdateUserPasswordBody = {
  oldPassword: string;
  newPassword: string;
};

export type UpdateUserPasswordResponse = {
  msg: string;
};
