import type { Request } from 'express';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { BadRequestError } from '../../errors';

// Відтворюємо конфлікти між читанням і записом без залежності від швидкості MongoDB.
const findOne = jest.fn();
const create = jest.fn();
const findOneAndUpdate = jest.fn();
const upsertSession = jest.fn();
const deliver = jest.fn();
jest.doMock('../../models/User', () => ({
  User: { findOne, create, findOneAndUpdate, countDocuments: () => 1 },
}));
jest.doMock('../../models/Token', () => ({
  Token: {
    findOne: () => ({ sort: () => null }),
    findOneAndUpdate: upsertSession,
    findById: () => null,
  },
}));
jest.doMock('../../utils/sendEmail', () => ({ sendEmail: deliver }));
const { login, register, resetPassword } =
  jest.requireActual<typeof import('../../controllers/authController')>('../../controllers/authController');

const body = { email: 'test@example.com', password: 'test-password', name: 'Test', token: 'a'.repeat(64) };
const req = { body, get: () => 'test' } as unknown as Request<Record<string, never>, unknown, typeof body>;
const res = {} as Parameters<typeof register>[1];
const account = { _id: '123', isVerified: false, comparePassword: async () => true };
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

    await expect(register(req, res)).rejects.toThrow(BadRequestError);

    expect(findOne).toHaveBeenCalledTimes(2);
    expect(deliver).not.toHaveBeenCalled();
  }
);

it.each([failure, duplicate])('propagates an unrecoverable signup error: %p', async error => {
  findOne.mockReturnValue({ select: () => null });
  create.mockImplementationOnce(() => { throw error; });

  await expect(register(req, res)).rejects.toBe(error);
  expect(deliver).not.toHaveBeenCalled();
});

it.each([failure, duplicate])('propagates an unrecoverable login error: %p', async error => {
  findOne.mockReturnValueOnce({ select: () => ({ ...account, isVerified: true }) });
  upsertSession.mockImplementationOnce(() => { throw error; });

  await expect(login(req, res)).rejects.toBe(error);
});

it('preserves unexpected database errors when resetting a password', async () => {
  const user = { save: async () => { throw failure; } };
  findOne.mockReturnValueOnce({ select: () => user });

  await expect(resetPassword(req, res)).rejects.toBe(failure);
});
