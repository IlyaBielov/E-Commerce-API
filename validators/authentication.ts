import Joi from 'joi';
import type {
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
  VerifyEmailBody,
} from '../types/authentication';

export const registerSchema = Joi.object<RegisterBody>({
  name: Joi.string().min(3).max(50).required(),
  email: Joi.string().email({ tlds: { allow: false } }).required(),
  password: Joi.string().min(6).required(),
}).required();

export const loginSchema = Joi.object<LoginBody>({
  email: Joi.string().email({ tlds: { allow: false } }).required(),
  password: Joi.string().required(),
}).required();

export const verifyEmailSchema = Joi.object<VerifyEmailBody>({
  email: Joi.string().email({ tlds: { allow: false } }).required(),
  verificationToken: Joi.string().length(80).hex().required(),
}).required();

export const forgotPasswordSchema = Joi.object<ForgotPasswordBody>({
  email: Joi.string().email({ tlds: { allow: false } }).required(),
}).required();

export const resetPasswordSchema = Joi.object<ResetPasswordBody>({
  email: Joi.string().email({ tlds: { allow: false } }).required(),
  token: Joi.string().length(64).hex().required(),
  password: Joi.string().min(6).required(),
}).required();
