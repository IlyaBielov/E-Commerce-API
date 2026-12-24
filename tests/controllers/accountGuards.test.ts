import { expect, it } from '@jest/globals';
import { forgotPassword, login, resetPassword, verifyEmail } from '../../controllers/authController';
import { updateUser, updateUserPassword } from '../../controllers/userController';
import { BadRequestError, UnauthenticatedError } from '../../errors';

// Перевіряємо захисні умови контролерів окремо від валідації Joi на маршрутах.
async function callWithEmptyBody<T extends { body: unknown }, R>(
  controller: (req: T, res: R) => Promise<unknown>
) {
  await controller({ body: {} } as T, {} as R);
}

it('requires credentials for login', async () => {
  await expect(callWithEmptyBody(login)).rejects.toThrow(BadRequestError);
});

it('requires a verification email and token', async () => {
  await expect(callWithEmptyBody(verifyEmail)).rejects.toThrow(UnauthenticatedError);
});

it('requires an email for password recovery', async () => {
  await expect(callWithEmptyBody(forgotPassword)).rejects.toThrow(BadRequestError);
});

it('requires complete password reset data', async () => {
  await expect(callWithEmptyBody(resetPassword)).rejects.toThrow(BadRequestError);
});

it('requires a name and email to update a profile', async () => {
  await expect(callWithEmptyBody(updateUser)).rejects.toThrow(BadRequestError);
});

it('requires both passwords to change a password', async () => {
  await expect(callWithEmptyBody(updateUserPassword)).rejects.toThrow(BadRequestError);
});
