import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { USER_ROLES } from '../../enums/userRoles';
import { NotFoundError, UnauthorizedError } from '../../errors';
import type { TokenUser } from '../../types/authentication';
import type { OrderLocals } from '../../types/order';

const order = { _id: new Types.ObjectId(), user: new Types.ObjectId() };
const orderId = order._id.toString();
const ownerId = order.user.toString();
const otherId = new Types.ObjectId().toString();

// Підміняємо запит до MongoDB, а права перевіряє справжня checkPermissions.
const findById = jest.fn<(id: string) => Promise<typeof order | null>>();
jest.doMock('../../models/Order', () => ({ Order: { findById } }));

const { loadOrder } = jest.requireActual<typeof import('../../middleware/loadOrder')>(
  '../../middleware/loadOrder'
);

function setup(userId: string, role: TokenUser['role']) {
  const req = { params: { id: orderId } } as Request<{ id: string }>;
  const user = { userId, name: 'Ilya', role };
  const res = { locals: { user } } as Response<unknown, OrderLocals>;
  const next = jest.fn();
  return { req, res, next };
}

describe('loadOrder', () => {
  beforeEach(() => {
    findById.mockReset();
  });

  it.each([
    { actor: 'owner', userId: ownerId, role: USER_ROLES.User },
    { actor: 'admin', userId: otherId, role: USER_ROLES.Admin },
  ])('loads the order for the $actor', async ({ userId, role }) => {
    const { req, res, next } = setup(userId, role);
    findById.mockResolvedValueOnce(order);

    await loadOrder(req, res, next);

    expect(findById).toHaveBeenCalledWith(orderId);
    expect(res.locals.order).toBe(order);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('denies another user access without exposing the order', async () => {
    const { req, res, next } = setup(otherId, USER_ROLES.User);
    findById.mockResolvedValueOnce(order);

    await expect(loadOrder(req, res, next)).rejects.toThrow(UnauthorizedError);

    expect(res.locals.order).toBeUndefined();
    expect(next).not.toHaveBeenCalled();
  });

  it('stops when the order does not exist', async () => {
    const { req, res, next } = setup(ownerId, USER_ROLES.User);
    findById.mockResolvedValueOnce(null);

    await expect(loadOrder(req, res, next)).rejects.toThrow(NotFoundError);

    expect(res.locals.order).toBeUndefined();
    expect(next).not.toHaveBeenCalled();
  });
});
