import type { ProductEntity } from './product.entity';
import type { productResponse } from '../../shared/presentation';

export type CreateProductParams = Record<string, never>;

export type CreateProductResponse = {
  product: ReturnType<typeof productResponse<ProductEntity>>;
};
