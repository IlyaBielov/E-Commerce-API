import type { InferSchemaType } from 'mongoose';
import type { Product } from '../models/Product';

type ProductData = InferSchemaType<typeof Product.schema>;

export type CreateProductBody = {
  name: string;
  price: number;
  description: string;
  category: ProductData['category'];
  company: ProductData['company'];
  image?: string;
  colors?: string[];
  featured?: boolean;
  freeShipping?: boolean;
  inventory?: number;
};

// Partial дозволяє передати в PATCH лише поля, які потрібно змінити.
export type UpdateProductBody = Partial<CreateProductBody>;
