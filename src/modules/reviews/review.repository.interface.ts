import type { ReviewEntity, ReviewRatingSummary } from './review.entity';
import type { CreateReviewBody, UpdateReviewBody } from './review.dto';
import type { ProductSummary } from '../products/product.entity';

export type ListedReview = Omit<ReviewEntity, 'product'> & { product: ProductSummary | null };
export interface ReviewRepository {
  create(data: CreateReviewBody & { user: string }): Promise<ReviewEntity>;
  findById(id: string): Promise<ReviewEntity | null>;
  findByProduct(id: string): Promise<ReviewEntity[]>;
  findAllWithProducts(): Promise<ListedReview[]>;
  update(id: string, data: UpdateReviewBody): Promise<ReviewEntity>;
  remove(id: string): Promise<void>;
  removeByProduct(id: string): Promise<void>;
  summarize(product: string): Promise<ReviewRatingSummary>;
}
