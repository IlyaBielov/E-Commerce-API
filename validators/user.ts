import Joi from 'joi';
import type { UpdateUserBody, UpdateUserPasswordBody } from '../types/user';

export const updateUserSchema = Joi.object<UpdateUserBody>({
  name: Joi.string().min(3).max(50).required(),
  email: Joi.string().email({ tlds: { allow: false } }).required(),
}).required();

export const updateUserPasswordSchema = Joi.object<UpdateUserPasswordBody>({
  oldPassword: Joi.string().required(),
  newPassword: Joi.string().min(6).required(),
}).required();
