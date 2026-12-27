import { beforeEach, expect, it, jest } from '@jest/globals';
import { BadRequestError } from '../../../src/shared/errors';

// Відтворюємо конфлікти між читанням і записом без залежності від швидкості MongoDB.
const findOne = jest.fn();
const create = jest.fn();
const findOneAndUpdate = jest.fn();
const upsertSession = jest.fn();
const deliver = jest.fn();
const replacePassword = jest.fn<() => Promise<boolean>>();
jest.doMock('../../../src/modules/users/user.model', () => ({
  User: { exists: () => null, findOne, create, findOneAndUpdate },
}));
jest.doMock('../../../src/shared/sessions/token.model', () => ({
  Token: {
    findOne: () => ({ sort: () => ({ session: () => null }) }),
    findOneAndUpdate: upsertSession,
    findById: () => ({ session: () => null }),
  },
}));

const { createAuthService } = jest.requireActual<
  typeof import('../../../src/modules/auth/auth.service')
>('../../../src/modules/auth/auth.service');
const { mongooseAuth } = jest.requireActual<
  typeof import('../../../src/modules/auth/auth.repository')
>('../../../src/modules/auth/auth.repository');
const { mongooseTokens } = jest.requireActual<
  typeof import('../../../src/shared/sessions/token.repository')
>('../../../src/shared/sessions/token.repository');
const { login, register, resetPassword } = createAuthService(mongooseAuth, mongooseTokens(null), {
  passwords: { hash: async () => 'hash', compare: async () => true },
  replacePassword,
  sendVerification: async () => deliver(),
  sendReset: async () => deliver(),
  readToken: () => null,
  sessionIdFor: () => 'session',
});

const body = {
  email: 'test@example.com',
  password: 'test-password',
  name: 'Test',
  token: 'a'.repeat(64),
};
const account = { _id: '123', isVerified: false, password: 'hash' };
const duplicate = Object.assign(new Error('Duplicate key'), { code: 11000 });
const failure = new Error('Database unavailable');

beforeEach(() => {
  jest.resetAllMocks();
});

it.each([null, { ...account, verificationToken: 'invalid' }])(
  'does not send an unusable verification link after a conflicting update (case $#)',
  async current => {
    findOne.mockReturnValueOnce({ select: () => account }).mockReturnValueOnce(current);
    findOneAndUpdate.mockReturnValueOnce(null);

    await expect(register(body)).rejects.toThrow(BadRequestError);

    expect(findOne).toHaveBeenCalledTimes(2);
    expect(deliver).not.toHaveBeenCalled();
  }
);

it.each([failure, duplicate])('propagates an unrecoverable signup error: %p', async error => {
  findOne.mockReturnValue({ select: () => null });
  create.mockImplementationOnce(() => {
    throw error;
  });

  await expect(register(body)).rejects.toBe(error);
  expect(deliver).not.toHaveBeenCalled();
});

it.each([failure, duplicate])('propagates an unrecoverable login error: %p', async error => {
  findOne.mockReturnValueOnce({ select: () => ({ ...account, isVerified: true }) });
  upsertSession.mockImplementationOnce(() => {
    throw error;
  });

  await expect(login(body, { ip: '127.0.0.1', userAgent: 'test' })).rejects.toBe(error);
});

it('preserves unexpected database errors when resetting a password', async () => {
  const user = account;
  replacePassword.mockImplementationOnce(() => {
    throw failure;
  });
  findOne.mockReturnValueOnce(user);

  await expect(resetPassword(body)).rejects.toBe(failure);
});

it('rejects a reset link consumed during the password update', async () => {
  findOne.mockReturnValueOnce(account);
  replacePassword.mockResolvedValueOnce(false);
  await expect(resetPassword(body)).rejects.toThrow(BadRequestError);
});

it('rejects login if the credentials changed while creating the session', async () => {
  findOne.mockReturnValueOnce({ select: () => ({ ...account, isVerified: true }) });
  upsertSession.mockReturnValueOnce({ isValid: true });
  await expect(login(body, { ip: '127.0.0.1', userAgent: 'test' })).rejects.toThrow(
    'Invalid Credentials'
  );
});
