import type { InferSchemaType } from 'mongoose';
import type { SingleOrderItemSchema } from '../models/Order';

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

export type UpdateOrderBody = {
  paymentIntentId: string;
};
