import type { TokenUser } from '../validation/tokens';

export type { TokenUser };

export type TokenUserSource = Pick<TokenUser, 'name' | 'role'> & {
  id: string;
};

export type AuthenticatedLocals = {
  user: TokenUser;
  sessionId: string;
};
