import type { Review } from '../models/Review';

export type ReviewRatingSummary = {
  averageRating: number;
  numOfReviews: number;
};

export type CreateReviewBody = {
  product: string;
  rating: number;
  title: string;
  comment: string;
};

export type UpdateReviewBody = {
  rating?: number;
  title?: string;
  comment?: string;
};

export type CreateReviewParams = Record<string, never>;

export type CreateReviewResponse = {
  review: InstanceType<typeof Review>;
};
