import type { CreateReviewBody, UpdateReviewBody } from './review.dto';
import type { ReviewRepository } from './review.repository.interface';
import type { Repositories, UnitOfWork } from '../../shared/unitOfWork';
import { requireProduct } from '../products/product.service';
import { NotFoundError } from '../../shared/errors';
import { checkPermissions } from '../../shared/utils/checkPermissions';
import type { TokenUser } from '../../shared/types/auth';

async function requireReview(reviews: ReviewRepository, id: string) {
  const review = await reviews.findById(id);
  if (!review) throw new NotFoundError(`No review with id ${id}`);
  return review;
}

async function refreshRating(tx: Repositories, product: string) {
  const summary = await tx.reviews.summarize(product);
  await tx.products.updateRating(product, summary);
}

export function createReviewService(reviews: ReviewRepository, unit: UnitOfWork) {
  return {
    createReview(body: CreateReviewBody, user: string) {
      return unit.execute(async tx => {
        await requireProduct(tx.products, body.product);
        const review = await tx.reviews.create({ ...body, user });
        await refreshRating(tx, review.product);
        return review;
      });
    },
    getAllReviews: () => reviews.findAllWithProducts(),
    getSingleReview: (id: string) => requireReview(reviews, id),
    updateReview(id: string, body: UpdateReviewBody, user: TokenUser) {
      return unit.execute(async tx => {
        const review = await requireReview(tx.reviews, id);
        checkPermissions(user, review.user);
        const updated = await tx.reviews.update(id, body);
        await refreshRating(tx, review.product);
        return updated;
      });
    },
    deleteReview(id: string, user: TokenUser) {
      return unit.execute(async tx => {
        const review = await requireReview(tx.reviews, id);
        checkPermissions(user, review.user);
        await tx.reviews.remove(id);
        await refreshRating(tx, review.product);
      });
    },
    getSingleProductReviews: (id: string) => reviews.findByProduct(id),
  };
}
