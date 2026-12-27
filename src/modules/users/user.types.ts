import type { TokenUser } from '../../shared/types/auth';

export type UpdateUserParams = Record<string, never>;

export type UpdateUserResponse = {
  user: TokenUser;
  msg?: string;
};

export type UpdateUserPasswordResponse = {
  msg: string;
};
