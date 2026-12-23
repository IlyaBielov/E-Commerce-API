import type { InferSchemaType } from 'mongoose';
import type { Order, SingleOrderItemSchema } from '../models/Order';
import type { AuthenticatedLocals } from './authentication';

// Виводимо поля позиції зі схеми до створення піддокумента Mongoose.
export type OrderItem = InferSchemaType<typeof SingleOrderItemSchema>;

// Клієнт надсилає ID і кількість. Решту полів позиції заповнює сервер.
export type CartItem = {
  product: string;
  amount: number;
};

export type CreateOrderBody = {
  items: CartItem[];
  tax: number;
  shippingFee: number;
};

export type CreateOrderParams = Record<string, never>;

export type CreateOrderResponse = {
  order: InstanceType<typeof Order>;
  clientSecret: string;
};

export type UpdateOrderBody = {
  paymentIntentId: string;
};

export type OrderLocals = AuthenticatedLocals & {
  order: InstanceType<typeof Order>;
};
