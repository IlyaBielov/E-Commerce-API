import { email } from '@sideway/address';
import { z } from 'zod';

// Зберігаємо правила для наявних адрес, включно з тестовими доменами.
export const emailSchema = z.string().refine(value => email.isValid(value, { tlds: false }), {
  message: 'Please provide a valid email',
});

export const nameSchema = z.string().trim().min(3).max(50);
// bcrypt обмежує довжину в байтах. Пароль не обрізаємо й не змінюємо.
export const passwordSchema = z
  .string()
  .min(6)
  .refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Password exceeds 72 UTF-8 bytes');
export const productIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product ID');
export const centsSchema = z.int().nonnegative();
