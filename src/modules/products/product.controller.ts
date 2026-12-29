import { productResponse, withApiId } from '../../shared/presentation';
import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { CreateProductBody, productsQuerySchema, UpdateProductBody } from './product.dto';
import type { CreateProductParams, CreateProductResponse } from './product.types';
import type { AuthenticatedLocals } from '../../shared/types/auth';
import { BadRequestError } from '../../shared/errors';
import { saveImage } from '../../shared/storage/localStorage.service';
import { productService } from '../../services';

export const createProduct = async (
  req: Request<CreateProductParams, CreateProductResponse, CreateProductBody>,
  res: Response<CreateProductResponse, AuthenticatedLocals>
) => {
  const product = await productService.createProduct(req.body, res.locals.user.userId);
  res.status(StatusCodes.CREATED).json({ product: productResponse(product) });
};

export const getAllProducts = async (req: Request, res: Response) => {
  const result = productsQuerySchema.safeParse(req.query);

  if (!result.success) {
    throw new BadRequestError('Invalid pagination parameters');
  }

  if (req.query.page !== undefined || req.query.limit !== undefined) {
    const { page, limit } = result.data;

    const { items, totalProducts, totalPages } = await productService.getProductsPage(result.data);

    res.status(StatusCodes.OK).json({
      products: items.map(productResponse),
      count: items.length,
      totalProducts,
      page,
      limit,
      totalPages,
    });

    return;
  }

  const products = await productService.getAllProducts();

  res.status(StatusCodes.OK).json({
    products: products.map(productResponse),
    count: products.length,
  });
};

export const getSingleProduct = async (req: Request<{ id: string }>, res: Response) => {
  const { reviews, ...product } = await productService.getSingleProduct(req.params.id);
  res
    .status(StatusCodes.OK)
    .json({ product: { ...productResponse(product), reviews: reviews.map(withApiId) } });
};

export const updateProduct = async (
  req: Request<{ id: string }, unknown, UpdateProductBody>,
  res: Response
) => {
  const product = await productService.updateProduct(req.params.id, req.body);
  res.status(StatusCodes.OK).json({ product: productResponse(product) });
};

export const deleteProduct = async (req: Request<{ id: string }>, res: Response) => {
  await productService.deleteProduct(req.params.id);
  res.status(StatusCodes.OK).json({
    msg: 'Success! Product removed.',
  });
};

export const uploadImage = async (req: Request, res: Response<{ image: string }>) => {
  const file = req.files?.image;
  if (!file || Array.isArray(file)) throw new BadRequestError('Please upload one image');
  const image = await saveImage(file.data, file.mimetype);
  res.status(StatusCodes.OK).json({ image });
};
