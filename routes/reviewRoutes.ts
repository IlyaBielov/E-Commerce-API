import { Router } from 'express';
import { authenticateUser } from '../middleware/authentication';
import { validateBody } from '../middleware/validateBody';
import { createReviewSchema, updateReviewSchema } from '../validators/review';
import {
  createReview,
  getAllReviews,
  getSingleReview,
  updateReview,
  deleteReview,
} from '../controllers/reviewController';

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
