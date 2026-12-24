import { expect, it } from '@jest/globals';
import { Types } from 'mongoose';
import { Order, SingleOrderItemSchema } from '../../models/Order';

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
