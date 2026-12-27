import type { NextFunction, Request, Response } from 'express';
import { orderService } from '../../services';
import type { OrderLocals } from './order.types';

export const loadOrder = async (
  req: Request<{ id: string }>,
  res: Response<unknown, OrderLocals>,
  next: NextFunction
) => {
  res.locals.order = await orderService.getSingleOrder(req.params.id, res.locals.user);
  next();
};
