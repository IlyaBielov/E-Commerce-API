import type { PRODUCT_CATEGORIES, PRODUCT_COMPANIES } from './product.constants';

export interface ProductEntity {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: (typeof PRODUCT_CATEGORIES)[number];
  company: (typeof PRODUCT_COMPANIES)[number];
  colors: string[];
  inventory: number;
  featured: boolean;
  freeShipping: boolean;
  averageRating: number;
  numOfReviews: number;
  user: string;
  createdAt: Date;
  updatedAt: Date;
}
export type ProductSummary = Pick<ProductEntity, 'id' | 'name' | 'company' | 'price'>;
export type StockLine = { product: ProductEntity; amount: number };
