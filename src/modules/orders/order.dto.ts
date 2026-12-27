import { z } from 'zod';
import { centsSchema, productIdSchema } from '../../shared/validation/fields';

// Кошик може містити додаткові поля. До сервісу передаємо лише ID та кількість.
const cartItemSchema = z.object({
  product: productIdSchema,
  amount: z.int().positive(),
});

export const createOrderSchema = z
  .strictObject({
    items: z.array(cartItemSchema).min(1),
    // Старі клієнти можуть надсилати ці поля, але суму визначає лише сервер.
    tax: centsSchema.optional(),
    shippingFee: centsSchema.optional(),
  })
  .transform(({ items }) => ({ items }));

export const updateOrderSchema = z.strictObject({
  paymentIntentId: z
    .string()
    .min(1)
    .refine(id => id === id.trim(), 'Remove surrounding whitespace'),
});

export type CreateOrderBody = z.infer<typeof createOrderSchema>;
export type UpdateOrderBody = z.infer<typeof updateOrderSchema>;
