import type { Response, Request } from 'express';
import type { AuthenticatedLocals } from '../types/authentication';
import type { CartItem, CreateOrderBody, OrderItem, UpdateOrderBody } from '../types/order';

import { StatusCodes } from 'http-status-codes';
import Joi from 'joi';
import * as CustomError from '../errors';
import { Order } from '../models/Order';
import Product from '../models/Product';
import { checkPermissions } from '../utils/checkPermissions';

// Joi перевіряє фактичний JSON. Суми передаємо цілими числами в центах.
const createOrderSchema = Joi.object<CreateOrderBody>({
  items: Joi.array()
    .items(
      Joi.object<CartItem>({
        product: Joi.string().hex().length(24).required(),
        amount: Joi.number().integer().positive().required(),
      }).unknown(true)
    )
    .min(1)
    .required(),
  tax: Joi.number().integer().min(0).required(),
  shippingFee: Joi.number().integer().min(0).required(),
}).required();

const updateOrderSchema = Joi.object<UpdateOrderBody>({
  paymentIntentId: Joi.string().trim().min(1).required(),
}).required();

// Заглушка для курсу, яка симулює відповідь платіжного сервісу.
const fakeStripeAPI = async ({ amount }: { amount: number; currency: string }) => {
  const client_secret = 'someRandomValue';
  return { client_secret, amount };
};

const getAllOrders = async (_req: Request, res: Response) => {
  const orders = await Order.find({});

  res.status(StatusCodes.OK).json({
    orders,
    count: orders.length,
  });
};

const getSingleOrder = async (
  req: Request<{ id: string }>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const { id: orderId } = req.params;

  const order = await Order.findById(orderId);

  if (!order) {
    throw new CustomError.NotFoundError(
      `No order with id : ${orderId}`
    );
  }

  checkPermissions(res.locals.user, order.user);

  res.status(StatusCodes.OK).json({ order });
};

const getCurrentUserOrders = async (_req: Request, res: Response<unknown, AuthenticatedLocals>) => {
  const orders = await Order.find({
    user: res.locals.user.userId,
  });

  res.status(StatusCodes.OK).json({
    orders,
    count: orders.length,
  });
};

const createOrder = async (
  req: Request<Record<string, never>, unknown, unknown>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  // Відхиляємо рядки на кшталт "100", щоб суми додавались як числа.
  const { error, value } = createOrderSchema.validate(req.body, { convert: false });

  if (error) {
    throw new CustomError.BadRequestError(error.message);
  }

  const { items: cartItems, tax, shippingFee } = value;
  const orderItems: OrderItem[] = [];
  let subtotal = 0;

  for (const item of cartItems) {
    const dbProduct = await Product.findById(item.product);

    if (!dbProduct) {
      throw new CustomError.NotFoundError(
        `No product with id : ${item.product}`
      );
    }

    // Ціна з БД визначає підсумок незалежно від ціни в запиті.
    const { name, price, image, _id } = dbProduct;

    const singleOrderItem = {
      amount: item.amount,
      name,
      price,
      image,
      product: _id,
    };

    orderItems.push(singleOrderItem);

    subtotal += item.amount * price;
  }

  const total = tax + shippingFee + subtotal;

  const paymentIntent = await fakeStripeAPI({
    amount: total,
    currency: 'usd',
  });

  const order = await Order.create({
    orderItems,
    total,
    subtotal,
    tax,
    shippingFee,
    clientSecret: paymentIntent.client_secret,
    user: res.locals.user.userId,
  });

  res.status(StatusCodes.CREATED).json({
    order,
    clientSecret: order.clientSecret,
  });
};

const updateOrder = async (
  req: Request<{ id: string }, unknown, unknown>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const { id: orderId } = req.params;

  const order = await Order.findById(orderId);

  if (!order) {
    throw new CustomError.NotFoundError(
      `No order with id : ${orderId}`
    );
  }

  checkPermissions(res.locals.user, order.user);

  const { error, value } = updateOrderSchema.validate(req.body, { convert: false });

  if (error) {
    throw new CustomError.BadRequestError(error.message);
  }

  // У сценарії курсу переводимо замовлення в paid після перевірки вводу.
  order.paymentIntentId = value.paymentIntentId;
  order.status = 'paid';

  await order.save();

  res.status(StatusCodes.OK).json({ order });
};

export {
  getAllOrders,
  getSingleOrder,
  getCurrentUserOrders,
  createOrder,
  updateOrder,
};
