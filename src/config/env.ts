import { z } from 'zod';

// JWT очікує строк дії в секундах, а cookie — у мілісекундах.
const seconds = { s: 1, m: 60, h: 3600, d: 86400 } as const;
const lifetime = z
  .string()
  .regex(/^[1-9]\d*[smhd]$/)
  .transform(value => {
    const unit = value.slice(-1) as keyof typeof seconds;
    return Number(value.slice(0, -1)) * seconds[unit];
  })
  .pipe(z.int().positive().max(8640000000000))
  .prefault('15m');

const required = z.string().regex(/\S/);
const unsignedInteger = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().nonnegative());
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.preprocess(
    value => (value === '' ? undefined : value),
    z.coerce.number().int().min(1).max(65535).default(5000)
  ),
  MONGO_URL: z.string().regex(/^mongodb(\+srv)?:\/\/[^/\s]+(?:\/\S*)?$/),
  TAX_PERCENT: unsignedInteger.pipe(z.number().max(100)).default(8),
  SHIPPING_FEE_CENTS: unsignedInteger.default(100),
  JWT_SECRET: required,
  JWT_LIFETIME: lifetime,
  FRONTEND_ORIGIN: z.url({ protocol: /^https?$/ }).pipe(
    z.string().refine(value => {
      const url = new URL(value);
      return !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash;
    })
  ),
  SMTP_USER: required,
  SMTP_PASS: required,
});

export function parseEnv(source: NodeJS.ProcessEnv) {
  const result = schema.safeParse(source);
  if (!result.success) {
    // У лог потрапляють лише назви змінних, без паролів та рядка підключення.
    const fields = result.error.issues.map(issue => issue.path.join('.'));
    throw new Error(`Invalid environment variables: ${fields.join(', ')}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
export const sessionConfig = {
  secure: env.NODE_ENV === 'production',
  accessSeconds: env.JWT_LIFETIME,
  refreshSeconds: 30 * 86400,
};

export const rateLimitConfig = {
  windowMs: 15 * 60 * 1000,
  max: 60,
};
