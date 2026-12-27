import type { Product } from './product.model';
import type { ProductEntity, ProductSummary } from './product.entity';

type Document = InstanceType<typeof Product>;

export function toSummary(doc: Document): ProductSummary {
  const id = String(doc._id);
  return { id, name: doc.name, company: doc.company, price: doc.price };
}

export function toProduct(doc: Document): ProductEntity {
  const {
    description,
    image,
    category,
    inventory,
    featured,
    freeShipping,
    averageRating,
    numOfReviews,
    createdAt,
    updatedAt,
  } = doc;
  return {
    ...toSummary(doc),
    description,
    image,
    category,
    inventory,
    featured,
    freeShipping,
    averageRating,
    numOfReviews,
    createdAt,
    updatedAt,
    colors: [...doc.colors],
    user: String(doc.user),
  };
}
