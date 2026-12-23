import type { Request, Response } from 'express';
import type { AuthenticatedLocals } from '../types/authentication';
import type {
  CreateReviewBody,
  CreateReviewParams,
  CreateReviewResponse,
  UpdateReviewBody,
} from '../types/review';

import { StatusCodes } from 'http-status-codes';
import { Review } from '../models/Review';
import { Product } from '../models/Product';
import * as CustomError from '../errors';
import { checkPermissions } from '../utils/checkPermissions';

const createReview = async (
  req: Request<CreateReviewParams, CreateReviewResponse, CreateReviewBody>,
  res: Response<CreateReviewResponse, AuthenticatedLocals>
) => {
  const { product: productId } = req.body;

  const isValidProduct = await Product.findById(productId);

  if (!isValidProduct) {
    throw new CustomError.NotFoundError(
      `No product with id : ${productId}`
    );
  }

  // Автором стає користувач із перевіреного токена.
  const review = await Review.create({
    ...req.body,
    user: res.locals.user.userId,
  });

  res.status(StatusCodes.CREATED).json({ review });
};

const getAllReviews = async (_req: Request, res: Response) => {
  const reviews = await Review.find({}).populate({
    path: 'product',
    select: 'name company price',
  });

  res.status(StatusCodes.OK).json({
    reviews,
    count: reviews.length,
  });
};

const getSingleReview = async (req: Request<{ id: string }>, res: Response) => {
  const { id: reviewId } = req.params;

  const review = await Review.findById(reviewId);

  if (!review) {
    throw new CustomError.NotFoundError(
      `No review with id ${reviewId}`
    );
  }

  res.status(StatusCodes.OK).json({ review });
};

const updateReview = async (
  req: Request<{ id: string }, unknown, UpdateReviewBody>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const { id: reviewId } = req.params;
  const { rating, title, comment } = req.body;

  const review = await Review.findById(reviewId);

  if (!review) {
    throw new CustomError.NotFoundError(
      `No review with id ${reviewId}`
    );
  }

  checkPermissions(res.locals.user, review.user);

  if (rating !== undefined) review.rating = rating;
  if (title !== undefined) review.title = title;
  if (comment !== undefined) review.comment = comment;

  // save запускає перерахунок рейтингу після зміни відгуку.
  await review.save();

  res.status(StatusCodes.OK).json({ review });
};

const deleteReview = async (
  req: Request<{ id: string }>,
  res: Response<unknown, AuthenticatedLocals>
) => {
  const { id: reviewId } = req.params;

  const review = await Review.findById(reviewId);

  if (!review) {
    throw new CustomError.NotFoundError(
      `No review with id ${reviewId}`
    );
  }

  checkPermissions(res.locals.user, review.user);

  await review.deleteOne();

  res.status(StatusCodes.OK).json({
    msg: 'Success! Review removed',
  });
};

const getSingleProductReviews = async (req: Request<{ id: string }>, res: Response) => {
  const { id: productId } = req.params;

  const reviews = await Review.find({ product: productId });

  res.status(StatusCodes.OK).json({
    reviews,
    count: reviews.length,
  });
};

export {
  createReview,
  getAllReviews,
  getSingleReview,
  updateReview,
  deleteReview,
  getSingleProductReviews,
};
