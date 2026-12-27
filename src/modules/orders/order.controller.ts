import { orderResponse } from '../../shared/presentation';
import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { AuthenticatedLocals } from '../../shared/types/auth';
import type { CreateOrderBody, UpdateOrderBody } from './order.dto';
import type { CreateOrderParams, CreateOrderResponse, OrderLocals } from './order.types';
import { orderService } from '../../services';

export const getAllOrders = async (_req: Request, res: Response) => {
  const orders = await orderService.getAllOrders();
  res.status(StatusCodes.OK).json({
    orders: orders.map(orderResponse),
    count: orders.length,
  });
};

export const getSingleOrder = async (
  _req: Request<{ id: string }>,
  res: Response<unknown, OrderLocals>
) => {
  res.status(StatusCodes.OK).json({ order: orderResponse(res.locals.order) });
};

export const getCurrentUserOrders = async (
  _req: Request,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const orders = await orderService.getCurrentUserOrders(res.locals.user.userId);
  res.status(StatusCodes.OK).json({
    orders: orders.map(orderResponse),
    count: orders.length,
  });
};

export const createOrder = async (
  req: Request<CreateOrderParams, CreateOrderResponse, CreateOrderBody>,
  res: Response<CreateOrderResponse, AuthenticatedLocals>
) => {
  const order = await orderService.createOrder(req.body, res.locals.user.userId);
  res.status(StatusCodes.CREATED).json({
    order: orderResponse(order),
    clientSecret: order.clientSecret,
  });
};

export const updateOrder = async (
  req: Request<{ id: string }, unknown, UpdateOrderBody>,
  res: Response<unknown, OrderLocals>
) => {
  const order = await orderService.updateOrder(req.body, res.locals.order);
  res.status(StatusCodes.OK).json({ order: orderResponse(order) });
};
