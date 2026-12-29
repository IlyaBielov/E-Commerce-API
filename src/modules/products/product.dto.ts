import { z } from 'zod';
import { centsSchema } from '../../shared/validation/fields';
import { PRODUCT_CATEGORIES, PRODUCT_COMPANIES } from './product.constants';

export const createProductSchema = z.strictObject({
  name: z.string().max(100).regex(/\S/, 'Product name cannot be blank'),
  price: centsSchema,
  description: z.string().trim().min(1).max(1000),
  image: z.string().trim().min(1).optional(),
  category: z.enum(PRODUCT_CATEGORIES),
  company: z.enum(PRODUCT_COMPANIES),
  colors: z.array(z.string().trim().min(1)).optional(),
  featured: z.boolean().optional(),
  freeShipping: z.boolean().optional(),
  inventory: z.int().nonnegative().optional(),
});

// PATCH дозволяє змінити частину полів, але порожній запит відхиляємо.
export const updateProductSchema = createProductSchema
  .partial()
  .refine(body => Object.keys(body).length > 0, 'Provide at least one product field');

export type CreateProductBody = z.infer<typeof createProductSchema>;
export type UpdateProductBody = z.infer<typeof updateProductSchema>;

const positiveInt = z
  .string()
  .regex(/^[1-9]\d*$/)
  .pipe(z.coerce.number<string>().int().positive());

export const productsQuerySchema = z.object({
  page: positiveInt.default(1),
  limit: positiveInt.pipe(z.number().max(100)).default(12),
});

export type ProductsQuery = z.infer<typeof productsQuerySchema>;
