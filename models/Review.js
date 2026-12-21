const mongoose = require('mongoose');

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
  }
);

ReviewSchema.index({ product: 1, user: 1 }, { unique: true });

ReviewSchema.statics.calculateAverageRating = async function (productId) {
  const result = await this.aggregate([
    {
      $match: { product: productId },
    },
    {
      $group: {
        // Після $match залишилися відгуки одного товару.
        _id: null,
        averageRating: { $avg: '$rating' },
        numOfReviews: { $sum: 1 },
      },
    },
  ]);

  // Після видалення останнього відгуку агрегація повертає [].
  await this.model('Product').findByIdAndUpdate(productId, {
    averageRating: result[0]?.averageRating ?? 0,
    numOfReviews: result[0]?.numOfReviews ?? 0,
  });
};

ReviewSchema.post('save', async function () {
  // У хуку this — документ, а його конструктор — модель Review.
  await this.constructor.calculateAverageRating(this.product);
});

// У Mongoose 9 для review.deleteOne() потрібен хук документа.
ReviewSchema.post(
  'deleteOne',
  { document: true, query: false },
  async function () {
    await this.constructor.calculateAverageRating(this.product);
  }
);

module.exports = mongoose.model('Review', ReviewSchema);
