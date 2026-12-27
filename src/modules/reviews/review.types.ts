import type { ReviewEntity } from './review.entity';
import type { withApiId } from '../../shared/presentation';

export type CreateReviewParams = Record<string, never>;

export type CreateReviewResponse = {
  review: ReturnType<typeof withApiId<ReviewEntity>>;
};
