import { join } from 'node:path';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import cors from 'cors';

import { env, rateLimitConfig } from './config/env';
import { BadRequestError } from './shared/errors';
import { authenticateUser } from './modules/auth/auth.middleware';
import { authRouter } from './modules/auth/auth.routes';
import { orderRouter } from './modules/orders/order.routes';
import { productRouter } from './modules/products/product.routes';
import { productReviewsRouter, reviewRouter } from './modules/reviews/review.routes';
import { createUserRouter } from './modules/users/user.routes';

import { errorHandlerMiddleware } from './shared/middleware/errorHandler.middleware';
import notFoundMiddleware from './shared/middleware/notFound.middleware';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  // Екрануємо <, > і & у JSON-відповідях без зміни даних після JSON.parse.
  app.set('json escape', true);

  app.use(helmet());
  app.use(cors({ origin: [new URL(env.FRONTEND_ORIGIN).origin], credentials: true }));
  if (env.NODE_ENV !== 'test') app.use(morgan('tiny'));
  app.use(rateLimit(rateLimitConfig));
  app.use(compression());
  app.use(express.static(join(process.cwd(), 'public')));

  app.use(express.json());
  app.use(cookieParser(env.JWT_SECRET));
  // У Express 5 req.query доступний лише для читання. Перевіряємо ключі без перезапису.
  app.use((req, _res, next) => {
    const fields = [req.body, req.params, req.headers, req.query];
    if (fields.some(value => mongoSanitize.has(value))) {
      throw new BadRequestError('Invalid request field');
    }
    next();
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', createUserRouter(authenticateUser));
  app.use('/api/v1/products', productRouter, productReviewsRouter);
  app.use('/api/v1/reviews', reviewRouter);
  app.use('/api/v1/orders', orderRouter);

  // Якщо жоден маршрут не відповів, повертаємо 404.
  app.use(notFoundMiddleware);
  // Ставимо останнім, щоб ловити помилки з усіх попередніх обробників.
  app.use(errorHandlerMiddleware);

  return app;
}
