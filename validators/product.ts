import Joi from 'joi';
import { PRODUCT_CATEGORIES, PRODUCT_COMPANIES } from '../enums/productOptions';
import type { CreateProductBody, UpdateProductBody } from '../types/product';

// POST і PATCH використовують однакові правила для окремих полів.
const productFields = {
  name: Joi.string().max(100).pattern(/\S/),
  price: Joi.number().integer().min(0),
  description: Joi.string().max(1000),
  image: Joi.string(),
  category: Joi.string().valid(...PRODUCT_CATEGORIES),
  company: Joi.string().valid(...PRODUCT_COMPANIES),
  colors: Joi.array().items(Joi.string()),
  featured: Joi.boolean(),
  freeShipping: Joi.boolean(),
  inventory: Joi.number().integer().min(0),
} satisfies Joi.StrictSchemaMap<CreateProductBody>;

// fork робить вибрані поля обов'язковими лише для POST.
export const createProductSchema = Joi.object<CreateProductBody>(productFields)
  .fork(['name', 'price', 'description', 'category', 'company'], field => field.required())
  .required();

// PATCH вимагає хоча б одне дозволене поле.
export const updateProductSchema = Joi.object<UpdateProductBody>(productFields).min(1).required();
