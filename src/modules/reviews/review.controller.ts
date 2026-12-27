import { withApiId, listedReviewResponse } from '../../shared/presentation';
import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { AuthenticatedLocals } from '../../shared/types/auth';
import type { CreateReviewBody, UpdateReviewBody } from './review.dto';
import type { CreateReviewParams, CreateReviewResponse } from './review.types';
import { reviewService } from '../../services';

export const createReview = async (
  req: Request<CreateReviewParams, CreateReviewResponse, CreateReviewBody>,
  res: Response<CreateReviewResponse, AuthenticatedLocals>
) => {
  const review = await reviewService.createReview(req.body, res.locals.user.userId);
  res.status(StatusCodes.CREATED).json({ review: withApiId(review) });
};

export const getAllReviews = async (_req: Request, res: Response) => {
  const reviews = await reviewService.getAllReviews();
  res.status(StatusCodes.OK).json({
    reviews: reviews.map(listedReviewResponse),
    count: reviews.length,
  });
};

export const getSingleReview = async (req: Request<{ id: string }>, res: Response) => {
  const review = await reviewService.getSingleReview(req.params.id);
  res.status(StatusCodes.OK).json({ review: withApiId(review) });
};

export const updateReview = async (
  req: Request<{ id: string }, unknown, UpdateReviewBody>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const review = await reviewService.updateReview(req.params.id, req.body, res.locals.user);
  res.status(StatusCodes.OK).json({ review: withApiId(review) });
};

export const deleteReview = async (
  req: Request<{ id: string }>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  await reviewService.deleteReview(req.params.id, res.locals.user);
  res.status(StatusCodes.OK).json({
    msg: 'Success! Review removed',
  });
};

export const getSingleProductReviews = async (req: Request<{ id: string }>, res: Response) => {
  const reviews = await reviewService.getSingleProductReviews(req.params.id);
  res.status(StatusCodes.OK).json({
    reviews: reviews.map(withApiId),
    count: reviews.length,
  });
};
