import { expect, it } from '@jest/globals';
import { parseEnv } from '../../src/config/env';

it('uses development defaults when optional settings are absent', () => {
  const config = parseEnv({
    ...process.env,
    NODE_ENV: undefined,
    PORT: '',
    JWT_LIFETIME: undefined,
  });
  expect(config).toMatchObject({ NODE_ENV: 'development', PORT: 5000, JWT_LIFETIME: 900 });
});

it.each([
  ['15m', 900],
  ['2h', 7200],
  ['60s', 60],
  ['1d', 86400],
] as const)('converts %s to seconds', (duration, seconds) => {
  const config = parseEnv({ ...process.env, PORT: '5100', JWT_LIFETIME: duration });
  expect(config.PORT).toBe(5100);
  expect(config.JWT_LIFETIME).toBe(seconds);
});

it.each([
  ['MONGO_URL', 'invalid'],
  ['JWT_SECRET', '  '],
  ['SMTP_USER', undefined],
  ['SMTP_PASS', ''],
  ['JWT_LIFETIME', '0h'],
  ['FRONTEND_ORIGIN', 'file:///tmp/site'],
  ['FRONTEND_ORIGIN', 'not-a-url'],
  ['FRONTEND_ORIGIN', 'https://shop.example.com/path'],
  ['FRONTEND_ORIGIN', 'https://shop.example.com?source=test'],
  ['FRONTEND_ORIGIN', 'https://shop.example.com#section'],
  ['PORT', '65536'],
  ['TAX_PERCENT', '101'],
  ['TAX_PERCENT', '   '],
  ['SHIPPING_FEE_CENTS', ''],
  ['FRONTEND_ORIGIN', 'https://user:pass@example.com'],
  ['MONGO_URL', 'mongodb://localhost:27017/db name'],
  ['SHIPPING_FEE_CENTS', '-1'],
  ['NODE_ENV', 'unknown'],
] as const)('rejects invalid %s', (key, value) => {
  expect(() => parseEnv({ ...process.env, [key]: value })).toThrow(key);
});

it('reports all invalid keys without exposing their values', () => {
  expect(() => parseEnv({ ...process.env, MONGO_URL: 'private', JWT_SECRET: '' })).toThrow(
    /^Invalid environment variables: MONGO_URL, JWT_SECRET$/
  );
});
