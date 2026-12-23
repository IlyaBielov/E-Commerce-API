import type { Response, Request } from 'express';
import type { AuthenticatedLocals } from '../types/authentication';
import type {
  CreateOrderBody,
  CreateOrderParams,
  CreateOrderResponse,
  OrderItem,
  OrderLocals,
  UpdateOrderBody,
} from '../types/order';

import { StatusCodes } from 'http-status-codes';
import * as CustomError from '../errors';
import { Order } from '../models/Order';
import { Product } from '../models/Product';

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
  _req: Request<{ id: string }>,
  res: Response<unknown, OrderLocals>
) => {
  res.status(StatusCodes.OK).json({ order: res.locals.order });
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
  req: Request<CreateOrderParams, CreateOrderResponse, CreateOrderBody>,
  res: Response<CreateOrderResponse, AuthenticatedLocals>
) => {
  const { items: cartItems, tax, shippingFee } = req.body;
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
  req: Request<{ id: string }, unknown, UpdateOrderBody>,
  res: Response<unknown, OrderLocals>
) => {
  const { order } = res.locals;

  // У сценарії курсу переводимо замовлення в paid після перевірки вводу.
  order.paymentIntentId = req.body.paymentIntentId;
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
