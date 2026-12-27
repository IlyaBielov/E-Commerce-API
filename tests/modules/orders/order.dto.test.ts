import { expect, it } from '@jest/globals';
import { createOrderSchema, updateOrderSchema } from '../../../src/modules/orders/order.dto';

it('drops client prices from cart items and rejects extra order fields', () => {
  const item = { product: 'a'.repeat(24), amount: 2 };
  const body = { items: [{ ...item, price: 1 }], tax: 0, shippingFee: 0 };
  expect(createOrderSchema.parse(body)).toEqual({ items: [item] });
  expect(createOrderSchema.safeParse({ ...body, total: 2 }).success).toBe(false);
});

it.each(['', ' ', ' pi_test', 'pi_test '])('rejects an invalid payment ID %p', paymentIntentId => {
  expect(updateOrderSchema.safeParse({ paymentIntentId }).success).toBe(false);
});
