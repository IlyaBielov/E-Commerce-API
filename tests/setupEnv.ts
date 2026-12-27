// Тестові значення встановлюємо до імпорту модулів API.
Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: '5000',
  MONGO_URL: 'mongodb://127.0.0.1:27017/test',
  JWT_SECRET: 'test-only-secret',
  JWT_LIFETIME: '1h',
  TAX_PERCENT: '8',
  SHIPPING_FEE_CENTS: '100',
  FRONTEND_ORIGIN: 'https://shop.example.com',
  SMTP_USER: 'sender@example.com',
  SMTP_PASS: 'test-only',
});
