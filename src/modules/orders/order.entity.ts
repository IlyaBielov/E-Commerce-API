import type { ORDER_STATUSES } from './order.constants';

export interface OrderItem {
  product: string;
  amount: number;
  price: number;
  name: string;
  image: string;
}
export interface NewOrder {
  user: string;
  orderItems: OrderItem[];
  subtotal: number;
  total: number;
  shippingFee: number;
  tax: number;
  clientSecret: string;
}
export interface OrderEntity extends NewOrder {
  id: string;
  orderItems: (OrderItem & { id: string })[];
  status: (typeof ORDER_STATUSES)[number];
  paymentIntentId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}
