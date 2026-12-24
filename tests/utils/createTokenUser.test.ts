import { describe, expect, it } from '@jest/globals';
import { Types } from 'mongoose';
import { USER_ROLES } from '../../enums/userRoles';
import { createTokenUser } from '../../utils/createTokenUser';

describe('createTokenUser', () => {
  it.each([USER_ROLES.User, USER_ROLES.Admin])(
    'returns only name, string userId and role for %s',
    (role) => {
      const id = '507f1f77bcf86cd799439011';
      const user = {
        _id: new Types.ObjectId(id),
        name: 'Ilya',
        role,
        email: 'ilya@example.com',
        password: 'test-password-hash',
      };

      const tokenUser = createTokenUser(user);

      // Тест має впасти, якщо до токена потрапить зайве поле.
      expect(tokenUser).toStrictEqual({
        name: user.name,
        userId: id,
        role,
      });
    }
  );
});
