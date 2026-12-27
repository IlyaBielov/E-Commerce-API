import type { OrderEntity } from '../modules/orders/order.entity';
import type { ProductSummary } from '../modules/products/product.entity';
import type { ListedReview } from '../modules/reviews/review.repository.interface';

// Формат API v1 зберігаємо на межі HTTP. Сутності мають один рядковий id.
export function withApiId<T extends { id: string }>({ id, ...fields }: T) {
  return { ...fields, _id: id };
}

export function productResponse<T extends ProductSummary>(product: T) {
  return { ...product, _id: product.id };
}

export function listedReviewResponse({ product, ...review }: ListedReview) {
  return { ...withApiId(review), product: product && productResponse(product) };
}

export function orderResponse({ version, orderItems, ...order }: OrderEntity) {
  return { ...withApiId(order), orderItems: orderItems.map(withApiId), __v: version };
}
