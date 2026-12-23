import Joi from 'joi';
import type { CreateReviewBody, UpdateReviewBody } from '../types/review';

const reviewFields = {
  rating: Joi.number().min(1).max(5),
  title: Joi.string().max(100).pattern(/\S/),
  comment: Joi.string(),
} satisfies Joi.StrictSchemaMap<UpdateReviewBody>;

export const createReviewSchema = Joi.object<CreateReviewBody>({
  ...reviewFields,
  product: Joi.string().hex().length(24).required(),
})
  .fork(['rating', 'title', 'comment'], field => field.required())
  .required();

export const updateReviewSchema = Joi.object<UpdateReviewBody>(reviewFields)
  .min(1)
  .required();
