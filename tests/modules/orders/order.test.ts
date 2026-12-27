import { expect, it, jest } from '@jest/globals';
import { mongooseOrders } from '../../../src/modules/orders/order.repository';
import { Types } from 'mongoose';
import { Order, SingleOrderItemSchema } from '../../../src/modules/orders/order.model';

it('validates each order item against SingleOrderItemSchema and reports the missing field', async () => {
  const item = { name: 'Desk', image: '/desk.jpg', price: 1250, product: new Types.ObjectId() };
  const order = new Order({
    user: new Types.ObjectId(),
    orderItems: [{ ...item, amount: 1 }, item],
    subtotal: 1250,
    tax: 0,
    shippingFee: 0,
    total: 1250,
    clientSecret: 'test-secret',
  });

  expect(Order.schema.path('orderItems').schema).toBe(SingleOrderItemSchema);
  await expect(order.validate()).rejects.toMatchObject({
    errors: { 'orderItems.1.amount': { kind: 'required' } },
  });
});

it('propagates unexpected storage failures during payment', async () => {
  const failure = new Error('write failed');
  const update = jest.spyOn(Order, 'findOneAndUpdate').mockImplementationOnce(() => {
    throw failure;
  });
  try {
    await expect(mongooseOrders(null).markPendingAsPaid('order', 'payment')).rejects.toBe(failure);
  } finally {
    update.mockRestore();
  }
});
