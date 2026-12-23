import Joi from 'joi';
import type { CartItem, CreateOrderBody, UpdateOrderBody } from '../types/order';

// Joi перевіряє фактичний JSON. Суми передаємо цілими числами в центах.
export const createOrderSchema = Joi.object<CreateOrderBody, true>({
  items: Joi.array()
    .items(
      Joi.object<CartItem, true>({
        product: Joi.string().hex().length(24).required(),
        amount: Joi.number().integer().positive().required(),
      }).unknown(true)
    )
    .min(1)
    .required(),
  tax: Joi.number().integer().min(0).required(),
  shippingFee: Joi.number().integer().min(0).required(),
}).required();

export const updateOrderSchema = Joi.object<UpdateOrderBody, true>({
  paymentIntentId: Joi.string().trim().min(1).required(),
}).required();
