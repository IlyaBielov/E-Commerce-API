import { Router } from 'express';
import { authenticateUser } from '../auth/auth.middleware';
import { validateBody } from '../../shared/middleware/validateBody.middleware';
import { createReviewSchema, updateReviewSchema } from './review.dto';
import {
  createReview,
  getAllReviews,
  getSingleReview,
  getSingleProductReviews,
  updateReview,
  deleteReview,
} from './review.controller';

export const productReviewsRouter = Router();
productReviewsRouter.get('/:id/reviews', getSingleProductReviews);

export const reviewRouter = Router();

reviewRouter
  .route('/')
  .get(getAllReviews)
  .post(authenticateUser, validateBody(createReviewSchema), createReview);

reviewRouter
  .route('/:id')
  .get(getSingleReview)
  .patch(authenticateUser, validateBody(updateReviewSchema), updateReview)
  .delete(authenticateUser, deleteReview);
