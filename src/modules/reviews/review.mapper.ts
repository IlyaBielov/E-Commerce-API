import type { Review } from './review.model';
import type { ReviewEntity } from './review.entity';

export function reviewFields(
  doc: Pick<
    InstanceType<typeof Review>,
    '_id' | 'user' | 'rating' | 'title' | 'comment' | 'createdAt' | 'updatedAt'
  >
) {
  const { rating, title, comment, createdAt, updatedAt } = doc;
  return {
    id: String(doc._id),
    user: String(doc.user),
    rating,
    title,
    comment,
    createdAt,
    updatedAt,
  };
}
export function toReview(doc: InstanceType<typeof Review>): ReviewEntity {
  return { ...reviewFields(doc), product: String(doc.product) };
}
