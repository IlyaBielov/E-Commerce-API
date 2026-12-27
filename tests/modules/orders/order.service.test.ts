import { expect, it, jest } from '@jest/globals';
import { createOrderService } from '../../../src/modules/orders/order.service';
import type { UnitOfWork } from '../../../src/shared/unitOfWork';
import { memoryStore } from '../../support/memory';

async function setup(failure?: Error) {
  const { state, unit, repositories } = memoryStore();
  const product = await repositories.products.create({
    name: 'Chair',
    price: 1250,
    description: 'Oak',
    category: 'office',
    company: 'ikea',
    user: 'admin',
    inventory: Number.MAX_SAFE_INTEGER,
  });
  state.products.delete(product.id);
  state.products.set('abc', { ...product, id: 'abc' });
  const payment = jest.fn(async (_input: { amount: number; currency: string }) => ({
    client_secret: 'test-secret',
  }));
  const transaction: UnitOfWork = {
    execute: work =>
      unit.execute(tx => {
        if (failure)
          tx.orders.create = async () => {
            throw failure;
          };
        return work(tx);
      }),
  };
  const { createOrder } = createOrderService(repositories.orders, transaction, {
    payment,
    taxPercent: 8,
    shippingFee: 100,
  });
  return { createOrder, payment, state };
}

it('combines repeated lines and charges the stored price once', async () => {
  const { createOrder, payment, state } = await setup();
  const items = [
    { product: 'abc', amount: 1, price: 1 },
    { product: 'ABC', amount: 1 },
  ];
  const order = await createOrder({ items }, 'buyer');
  expect(payment).toHaveBeenCalledWith({ amount: 2800, currency: 'usd' });
  expect(order).toMatchObject({
    orderItems: [{ product: 'abc', amount: 2, price: 1250 }],
    user: 'buyer',
    subtotal: 2500,
    tax: 200,
    shippingFee: 100,
    total: 2800,
    clientSecret: 'test-secret',
  });
  expect(state.orders.size).toBe(1);
  expect(state.products.get('abc')?.inventory).toBe(Number.MAX_SAFE_INTEGER - 2);
});

it('rolls back the stock reservation if creating an order fails', async () => {
  const failure = new Error('Order write failed');
  const { createOrder, state } = await setup(failure);
  await expect(createOrder({ items: [{ product: 'abc', amount: 1 }] }, 'buyer')).rejects.toBe(
    failure
  );
  expect(state.products.get('abc')?.inventory).toBe(Number.MAX_SAFE_INTEGER);
  expect(state.orders.size).toBe(0);
});

it.each([
  [Number.MAX_SAFE_INTEGER, 1, 'Invalid quantity'],
  [Number.MAX_SAFE_INTEGER, 0, 'Invalid subtotal'],
  [Math.floor(Number.MAX_SAFE_INTEGER / 1250), 0, 'Invalid total'],
] as const)('rejects unsafe arithmetic (%s + %s)', async (amount, extra, message) => {
  const { createOrder, payment, state } = await setup();
  const items = [{ product: 'abc', amount }];
  if (extra) items.push({ product: 'abc', amount: extra });
  await expect(createOrder({ items }, 'buyer')).rejects.toThrow(message);
  expect(payment).not.toHaveBeenCalled();
  expect(state.orders.size).toBe(0);
});

it.each([[], [{ product: 'abc', amount: 0 }], [{ product: 'abc', amount: -1 }]])(
  'rejects an invalid cart before stock changes (case %#)',
  async (...items) => {
    const { createOrder, state, payment } = await setup();
    await expect(createOrder({ items }, 'buyer')).rejects.toThrow();
    expect(state.orders.size).toBe(0);
    expect(payment).not.toHaveBeenCalled();
  }
);

it('rejects a negative catalog price even if shipping covers it', async () => {
  const { createOrder, state, payment } = await setup();
  state.products.get('abc')!.price = -1;
  await expect(createOrder({ items: [{ product: 'abc', amount: 1 }] }, 'buyer')).rejects.toThrow();
  expect(payment).not.toHaveBeenCalled();
});

it('handles deletion between order lookup and payment', async () => {
  const { state, unit, repositories } = memoryStore();
  const service = createOrderService(repositories.orders, unit, {
    taxPercent: 0,
    shippingFee: 0,
    payment: async () => ({ client_secret: 'test' }),
  });
  const order = await repositories.orders.create({
    user: 'buyer',
    orderItems: [{ product: 'abc', name: 'Cup', price: 100, amount: 1, image: 'cup.jpg' }],
    subtotal: 100,
    tax: 0,
    shippingFee: 0,
    total: 100,
    clientSecret: 'test',
  });
  state.orders.delete(order.id);
  await expect(service.updateOrder({ paymentIntentId: 'payment' }, order)).rejects.toThrow(
    'No order'
  );
});
