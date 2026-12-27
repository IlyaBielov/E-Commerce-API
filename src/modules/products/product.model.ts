import mongoose from 'mongoose';
import { PRODUCT_CATEGORIES, PRODUCT_COMPANIES } from './product.constants';

const ProductSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      required: [true, 'Please provide product name'],
      maxLength: 100,
    },
    price: {
      type: Number,
      required: [true, 'Please provide product price'],
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
    description: {
      type: String,
      required: [true, 'Please provide product description'],
      maxLength: 1000,
    },
    image: {
      type: String,
      default: '/uploads/example.jpeg',
    },
    category: {
      type: String,
      required: true,
      enum: PRODUCT_CATEGORIES,
    },
    company: {
      type: String,
      required: true,
      enum: PRODUCT_COMPANIES,
    },
    colors: {
      type: [String],
      default: ['#222'],
    },
    featured: {
      type: Boolean,
      default: false,
    },
    freeShipping: {
      type: Boolean,
      default: false,
    },
    inventory: {
      type: Number,
      min: 0,
      default: 15,
      validate: Number.isSafeInteger,
    },
    averageRating: {
      type: Number,
      default: 0,
    },
    numOfReviews: {
      type: Number,
      default: 0,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: { versionKey: false, virtuals: true },
    toObject: { virtuals: true },
  }
);

export const Product = mongoose.model('Product', ProductSchema);
