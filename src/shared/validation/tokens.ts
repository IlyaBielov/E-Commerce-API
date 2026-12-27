import { z } from 'zod';
import { USER_ROLES } from '../types/roles';

const tokenUserSchema = z.object({
  userId: z.string().min(1),
  name: z.string(),
  role: z.enum(USER_ROLES),
});

export const accessTokenSchema = z.object({
  type: z.literal('access'),
  sessionId: z.string().min(1),
  user: tokenUserSchema,
});

export const refreshTokenSchema = z.object({
  type: z.literal('refresh'),
  user: tokenUserSchema,
  refreshToken: z.string().min(1),
});

export type TokenUser = z.infer<typeof tokenUserSchema>;

export type SessionTokenPayload =
  z.infer<typeof accessTokenSchema> | z.infer<typeof refreshTokenSchema>;
