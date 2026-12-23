import type { TokenUser, TokenUserSource } from '../types/authentication';

const createTokenUser = (user: TokenUserSource): TokenUser => {
  return {
    name: user.name,
    userId: user._id.toString(), // В обох гілках автентифікації ID буде рядком.
    role: user.role,
  };
};

module.exports = createTokenUser;
