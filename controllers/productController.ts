import type { Request, Response } from 'express';
import type {
  CreateProductBody,
  CreateProductParams,
  CreateProductResponse,
  UpdateProductBody,
} from '../types/product';
import type { AuthenticatedLocals } from '../types/authentication';

import { StatusCodes } from 'http-status-codes';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Product } from '../models/Product';
import * as CustomError from '../errors';
import type { UploadedFile } from 'express-fileupload';

const imageExtensions = new Map([
  ['image/jpeg', '.jpeg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const createProduct = async (
  req: Request<CreateProductParams, CreateProductResponse, CreateProductBody>,
  res: Response<CreateProductResponse, AuthenticatedLocals>
) => {
  // ID автора беремо з перевіреної сесії.
  const product = await Product.create({
    ...req.body,
    user: res.locals.user.userId,
  });

  res.status(StatusCodes.CREATED).json({ product });
};

const getAllProducts = async (_req: Request, res: Response) => {
  const products = await Product.find({});

  res.status(StatusCodes.OK).json({
    products,
    count: products.length,
  });
};

const getSingleProduct = async (req: Request<{ id: string }>, res: Response) => {
  const { id: productId } = req.params;

  const product = await Product.findById(productId)
    .populate('reviews');

  if (!product) {
    throw new CustomError.NotFoundError(
      `No product with id : ${productId}`
    );
  }

  res.status(StatusCodes.OK).json({ product });
};

const updateProduct = async (
  req: Request<{ id: string }, unknown, UpdateProductBody>,
  res: Response
) => {
  const { id: productId } = req.params;

  // Передаємо перевірені Joi поля й запускаємо валідатори Mongoose.
  const product = await Product.findByIdAndUpdate(
    productId,
    req.body,
    {
      returnDocument: 'after',
      runValidators: true,
    }
  );

  if (!product) {
    throw new CustomError.NotFoundError(
      `No product with id : ${productId}`
    );
  }

  res.status(StatusCodes.OK).json({ product });
};

const deleteProduct = async (req: Request<{ id: string }> , res: Response) => {
  const { id: productId } = req.params;

  const product = await Product.findById(productId);

  if (!product) {
    throw new CustomError.NotFoundError(
      `No product with id : ${productId}`
    );
  }

  // Видаляємо документ, щоб спрацював хук очищення відгуків.
  await product.deleteOne();

  res.status(StatusCodes.OK).json({
    msg: 'Success! Product removed.',
  });
};

const uploadImage = async (req: Request, res: Response<{ image: string }>) => {
  const productImage: UploadedFile | UploadedFile[] | undefined =
    req.files?.image;

  if (!productImage || Array.isArray(productImage)) {
    throw new CustomError.BadRequestError('Please upload one image');
  }

  const extension = imageExtensions.get(productImage.mimetype);

  if (!extension) {
    throw new CustomError.BadRequestError('Please upload an image');
  }

  const fileName = `${randomUUID()}${extension}`;
  const imagePath = path.join(process.cwd(), 'public/uploads', fileName);

  await productImage.mv(imagePath);

  res.status(StatusCodes.OK).json({ image: `/uploads/${fileName}` });
};

export {
  createProduct,
  getAllProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
  uploadImage,
};
