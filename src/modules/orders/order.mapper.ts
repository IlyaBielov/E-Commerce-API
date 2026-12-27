import type { Order } from './order.model';
import type { OrderEntity } from './order.entity';

export function toOrder(doc: InstanceType<typeof Order>): OrderEntity {
  const {
    subtotal,
    tax,
    shippingFee,
    total,
    status,
    clientSecret,
    paymentIntentId,
    createdAt,
    updatedAt,
    __v,
  } = doc;
  return {
    id: String(doc._id),
    user: String(doc.user),
    subtotal,
    tax,
    shippingFee,
    total,
    status,
    clientSecret,
    paymentIntentId,
    createdAt,
    updatedAt,
    version: __v,
    orderItems: Array.from(doc.orderItems, item => ({
      id: String(item._id),
      product: String(item.product),
      name: item.name,
      amount: item.amount,
      image: item.image,
      price: item.price,
    })),
  };
}
