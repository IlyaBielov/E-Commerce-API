import type { NextFunction, Request, Response } from 'express';
import { NotFoundError } from '../errors';
import { Order } from '../models/Order';
import type { OrderLocals } from '../types/order';
import { checkPermissions } from '../utils/checkPermissions';

export const loadOrder = async (
  req: Request<{ id: string }>,
  res: Response<unknown, OrderLocals>,
  next: NextFunction
) => {
  const { id: orderId } = req.params;
  const order = await Order.findById(orderId);

  if (!order) {
    throw new NotFoundError(`No order with id : ${orderId}`);
  }

  checkPermissions(res.locals.user, order.user);
  res.locals.order = order;
  next();
};
