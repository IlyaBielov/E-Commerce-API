import { writeOptions } from '../../db/writeOptions';
import { Types, type ClientSession } from 'mongoose';
import { mapOptional } from '../../db/mapper';
import type { Product } from '../products/product.model';
import { toSummary } from '../products/product.mapper';
import { Review } from './review.model';
import { toReview, reviewFields } from './review.mapper';
import type { ReviewRepository } from './review.repository.interface';
import type { ReviewRatingSummary } from './review.entity';

export function mongooseReviews(session: ClientSession | null): ReviewRepository {
  return {
    async create(data) {
      return toReview(await new Review(data).save(writeOptions(session)));
    },
    async findById(id) {
      return mapOptional(await Review.findById(id).session(session), toReview);
    },
    async findByProduct(product) {
      return (await Review.find({ product }).session(session)).map(toReview);
    },
    async findAllWithProducts() {
      const docs = await Review.find({})
        .session(session)
        .populate<{ product: InstanceType<typeof Product> | null }>({
          path: 'product',
          select: 'name company price',
        });
      return docs.map(doc => {
        const product = doc.product;
        return { ...reviewFields(doc), product: mapOptional(product, toSummary) };
      });
    },
    async update(id, data) {
      return toReview(
        await Review.findByIdAndUpdate(id, data, {
          ...writeOptions(session),
          runValidators: true,
          returnDocument: 'after',
        }).orFail()
      );
    },
    async remove(id) {
      await Review.deleteOne({ _id: id }, writeOptions(session));
    },
    async removeByProduct(product) {
      await Review.deleteMany({ product }, writeOptions(session));
    },
    async summarize(product) {
      const [summary] = await Review.aggregate<ReviewRatingSummary>([
        { $match: { product: new Types.ObjectId(product) } },
        { $group: { _id: null, averageRating: { $avg: '$rating' }, numOfReviews: { $sum: 1 } } },
        { $project: { _id: 0 } },
      ]).session(session);
      return summary ?? { averageRating: 0, numOfReviews: 0 };
    },
  };
}
