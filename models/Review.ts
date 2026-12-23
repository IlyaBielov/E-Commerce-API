import mongoose, { type Types } from 'mongoose';
import type { ReviewRatingSummary } from '../types/review';
import { Product } from './Product';

const ReviewSchema = new mongoose.Schema(
  {
    rating: {
      type: Number,
      min: 1,
      max: 5,
      required: [true, 'Please provide rating'],
    },
    title: {
      type: String,
      trim: true,
      required: [true, 'Please provide review title'],
      maxLength: 100,
    },
    comment: {
      type: String,
      required: [true, 'Please provide review text'],
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: { versionKey: false },
    statics: {
      async calculateAverageRating(productId: Types.ObjectId): Promise<void> {
        const [summary] = await this.aggregate<ReviewRatingSummary>([
          { $match: { product: productId } },
          {
            $group: {
              _id: null,
              averageRating: { $avg: '$rating' },
              numOfReviews: { $sum: 1 },
            },
          },
        ]);

        await Product.findByIdAndUpdate(productId, {
          averageRating: summary?.averageRating ?? 0,
          numOfReviews: summary?.numOfReviews ?? 0,
        });
      },
    },
  }
);

ReviewSchema.index({ product: 1, user: 1 }, { unique: true });

ReviewSchema.post('save', async function () {
  await Review.calculateAverageRating(this.product);
});

ReviewSchema.post(
  'deleteOne',
  { document: true, query: false },
  async function () {
    await Review.calculateAverageRating(this.product);
  }
);

export const Review = mongoose.model('Review', ReviewSchema);
