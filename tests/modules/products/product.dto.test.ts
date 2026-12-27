import { expect, it } from '@jest/globals';
import {
  createProductSchema,
  updateProductSchema,
} from '../../../src/modules/products/product.dto';

it('accepts a free product with no inventory', () => {
  const product = {
    name: 'Desk',
    description: 'Display model',
    category: 'office',
    company: 'ikea',
    price: 0,
    inventory: 0,
  };
  expect(createProductSchema.parse(product)).toEqual(product);
  expect(updateProductSchema.parse({ price: 0 })).toEqual({ price: 0 });
});

it.each([
  {},
  { price: '0' },
  { price: 1.25 },
  { featured: 'false' },
  { name: '   ' },
  { colors: [''] },
  { price: 100, user: 'other' },
])('rejects an invalid product patch %p', body => {
  expect(updateProductSchema.safeParse(body).success).toBe(false);
});
