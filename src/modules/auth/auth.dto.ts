import { isEmail } from 'validator';
import { z } from 'zod';
import { emailSchema, nameSchema, passwordSchema } from '../../shared/validation/fields';

export const registerSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1),
});

export const verifyEmailSchema = z.strictObject({
  email: emailSchema,
  verificationToken: z.string().regex(/^[a-f\d]{80}$/i, 'Invalid verification token'),
});

const recoveryEmail = emailSchema.refine(value => isEmail(value), 'Please provide a valid email');

export const forgotPasswordSchema = z.strictObject({ email: recoveryEmail });

export const resetPasswordSchema = z.strictObject({
  email: recoveryEmail,
  token: z.string().regex(/^[a-f\d]{64}$/, 'Invalid reset token'),
  password: passwordSchema,
});

export type RegisterBody = z.infer<typeof registerSchema>;
export type LoginBody = z.infer<typeof loginSchema>;
export type VerifyEmailBody = z.infer<typeof verifyEmailSchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordSchema>;
