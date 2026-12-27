import type { CreateOrderBody, UpdateOrderBody } from './order.dto';
import * as CustomError from '../../shared/errors';
import type { OrderRepository } from './order.repository.interface';
import type { OrderEntity } from './order.entity';
import { reserveProducts } from '../products/product.service';
import type { TokenUser } from '../../shared/types/auth';
import type { UnitOfWork } from '../../shared/unitOfWork';
import { checkPermissions } from '../../shared/utils/checkPermissions';

interface Checkout {
  taxPercent: number;
  shippingFee: number;
  payment(input: { amount: number; currency: string }): Promise<{ client_secret: string }>;
}

export function createOrderService(
  orderRepository: OrderRepository,
  unit: UnitOfWork,
  checkout: Checkout
) {
  const getSingleOrder = async (orderId: string, user: TokenUser) => {
    const order = await orderRepository.findById(orderId);
    if (!order) {
      throw new CustomError.NotFoundError(`No order with id : ${orderId}`);
    }

    checkPermissions(user, order.user);
    return order;
  };

  const getAllOrders = async () => {
    return orderRepository.findAll();
  };

  const getCurrentUserOrders = async (userId: string) => {
    return orderRepository.findByUser(userId);
  };

  const createOrder = async ({ items }: CreateOrderBody, userId: string) => {
    if (!items.length) throw new CustomError.BadRequestError('Empty cart');
    const quantities = new Map<string, number>();
    for (const item of items) {
      if (!Number.isSafeInteger(item.amount) || item.amount <= 0) {
        throw new CustomError.BadRequestError('Invalid quantity');
      }
      const id = item.product.toLowerCase();
      const amount = (quantities.get(id) ?? 0) + item.amount;
      if (!Number.isSafeInteger(amount)) throw new CustomError.BadRequestError('Invalid quantity');
      quantities.set(id, amount);
    }

    return unit.execute(async tx => {
      const lines = await reserveProducts(quantities, tx.products);
      const orderItems = lines.map(({ product, amount }) => ({
        product: product.id,
        name: product.name,
        image: product.image,
        price: product.price,
        amount,
      }));

      const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.amount, 0);
      if (!Number.isSafeInteger(subtotal))
        throw new CustomError.BadRequestError('Invalid subtotal');

      // Округлюємо податок до цента один раз для всього кошика.
      const tax = Number((BigInt(subtotal) * BigInt(checkout.taxPercent) + 50n) / 100n);
      const shippingFee = lines.every(({ product }) => product.freeShipping)
        ? 0
        : checkout.shippingFee;
      const total = subtotal + tax + shippingFee;
      if (!Number.isSafeInteger(total)) throw new CustomError.BadRequestError('Invalid total');

      // Ця заглушка не виконує зовнішній платіж. MongoDB може повторити транзакцію.
      const paymentIntent = await checkout.payment({ amount: total, currency: 'usd' });
      return tx.orders.create({
        orderItems,
        total,
        subtotal,
        tax,
        shippingFee,
        clientSecret: paymentIntent.client_secret,
        user: userId,
      });
    });
  };

  const updateOrder = async (body: UpdateOrderBody, order: OrderEntity) => {
    const paid = await orderRepository.markPendingAsPaid(order.id, body.paymentIntentId);
    if (paid) return paid;
    // Після паралельного запиту перевіряємо актуальний стан, а не копію з middleware.
    const current = await orderRepository.findById(order.id);
    if (!current) throw new CustomError.NotFoundError(`No order with id : ${order.id}`);
    if (current.status === 'paid' && current.paymentIntentId === body.paymentIntentId)
      return current;
    throw new CustomError.ConflictError('Order is no longer pending');
  };
  return { getSingleOrder, getAllOrders, getCurrentUserOrders, createOrder, updateOrder };
}
