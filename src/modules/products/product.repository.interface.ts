import type { ProductEntity, StockLine } from './product.entity';
import type { CreateProductBody, UpdateProductBody } from './product.dto';
import type { ReviewRatingSummary } from '../reviews/review.entity';

export interface ProductRepository {
  findAll(skip?: number, limit?: number): Promise<ProductEntity[]>;

  findById(id: string): Promise<ProductEntity | null>;

  create(data: CreateProductBody & { user: string }): Promise<ProductEntity>;

  update(id: string, data: UpdateProductBody): Promise<ProductEntity | null>;

  remove(id: string): Promise<void>;

  findByIds(ids: string[]): Promise<ProductEntity[]>;

  decrementStock(lines: StockLine[]): Promise<number>;

  updateRating(id: string, summary: ReviewRatingSummary): Promise<void>;

  countAll(): Promise<number>;
}
