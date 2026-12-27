import { z } from 'zod';
import { productIdSchema } from '../../shared/validation/fields';

const reviewFields = z.strictObject({
  rating: z.number().min(1).max(5),
  title: z.string().max(100).regex(/\S/, 'Review title cannot be blank'),
  comment: z.string().trim().min(1),
});

// Прив'язку до товару задаємо лише під час створення відгуку.
export const createReviewSchema = reviewFields.extend({ product: productIdSchema });

export const updateReviewSchema = reviewFields
  .partial()
  .refine(body => Object.keys(body).length > 0, 'Provide at least one review field');

export type CreateReviewBody = z.infer<typeof createReviewSchema>;
export type UpdateReviewBody = z.infer<typeof updateReviewSchema>;
