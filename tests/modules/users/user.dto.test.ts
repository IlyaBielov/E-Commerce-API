import { expect, it } from '@jest/globals';
import { updateUserSchema, updateUserPasswordSchema } from '../../../src/modules/users/user.dto';

it.each([{}, { name: 'Ilya' }, { email: 'ilya@example.com' }])(
  'requires a name and email to update a profile: %p',
  body => expect(updateUserSchema.safeParse(body).success).toBe(false)
);

it.each([{}, { oldPassword: 'original' }, { newPassword: 'updated' }])(
  'requires both passwords for a password change: %p',
  body => expect(updateUserPasswordSchema.safeParse(body).success).toBe(false)
);
