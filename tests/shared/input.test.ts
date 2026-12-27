import { expect, it } from '@jest/globals';
import { registerSchema, resetPasswordSchema } from '../../src/modules/auth/auth.dto';
import { updateUserPasswordSchema } from '../../src/modules/users/user.dto';
import { updateProductSchema } from '../../src/modules/products/product.dto';
import { updateReviewSchema } from '../../src/modules/reviews/review.dto';

it('measures new password length in UTF-8 bytes for bcrypt', () => {
  const account = { name: 'Buyer', email: 'test@example.com' };
  const password = 'ї'.repeat(36);
  expect(registerSchema.safeParse({ ...account, password }).success).toBe(true);
  const tooLong = password + 'x';
  expect(registerSchema.safeParse({ ...account, password: tooLong }).success).toBe(false);
  expect(
    resetPasswordSchema.safeParse({
      email: account.email,
      password: tooLong,
      token: 'a'.repeat(64),
    }).success
  ).toBe(false);
  expect(
    updateUserPasswordSchema.safeParse({ oldPassword: 'test', newPassword: tooLong }).success
  ).toBe(false);
});

it('rejects blank names, empty product fields and whitespace reviews', () => {
  expect(
    registerSchema.safeParse({ name: '   ', email: 'buyer@example.com', password: 'example' })
      .success
  ).toBe(false);
  for (const field of [{ description: ' ' }, { image: ' ' }, { colors: [' '] }])
    expect(updateProductSchema.safeParse(field).success).toBe(false);
  expect(updateReviewSchema.safeParse({ comment: '  ' }).success).toBe(false);
});
