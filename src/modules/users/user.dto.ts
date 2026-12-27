import { z } from 'zod';
import { emailSchema, nameSchema, passwordSchema } from '../../shared/validation/fields';

export const updateUserSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
});

export const updateUserPasswordSchema = z.strictObject({
  oldPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export type UpdateUserBody = z.infer<typeof updateUserSchema>;
export type UpdateUserPasswordBody = z.infer<typeof updateUserPasswordSchema>;
