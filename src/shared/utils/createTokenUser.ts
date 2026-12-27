import type { TokenUser, TokenUserSource } from '../types/auth';

const createTokenUser = (user: TokenUserSource): TokenUser => {
  return {
    name: user.name,
    userId: user.id,
    role: user.role,
  };
};

export { createTokenUser };
