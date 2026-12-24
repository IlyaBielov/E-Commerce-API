import 'express-async-errors'; // Передає помилки з async-обробників в errorHandler
import { join } from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import fileUpload from 'express-fileupload';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import xss from 'xss-clean';
import mongoSanitize from 'express-mongo-sanitize';
import cors from 'cors';

import { authRouter } from './routes/authRoutes';
import { orderRouter } from './routes/orderRoutes';
import { productRouter } from './routes/productRoutes';
import { reviewRouter } from './routes/reviewRoutes';
import { userRouter } from './routes/userRoutes';

import { errorHandlerMiddleware } from './middleware/error-handler';
import notFoundMiddleware from './middleware/not-found';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 60,
    })
  );

  app.use(helmet());
  app.use(cors());
  app.use(xss());
  app.use(mongoSanitize());

  if (process.env.NODE_ENV !== 'test') app.use(morgan('tiny')); // Логуємо запити, навіть якщо розбір JSON завершиться помилкою
  app.use(express.json()); // Розбирає JSON у req.body до виклику маршруту
  // Після перевірки підпису accessToken і refreshToken доступні в req.signedCookies.
  app.use(cookieParser(process.env.JWT_SECRET));

  app.use(express.static(join(process.cwd(), 'public')));

  // Відхиляємо файли понад 1 МіБ до виклику контролера.
  app.use(fileUpload({
    limits: { fileSize: 1024 * 1024 },
    abortOnLimit: true,
  }));

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', userRouter);
  app.use('/api/v1/products', productRouter);
  app.use('/api/v1/reviews', reviewRouter);
  app.use('/api/v1/orders', orderRouter);

  // Якщо жоден маршрут не відповів, повертаємо 404.
  app.use(notFoundMiddleware);
  // Ставимо останнім, щоб ловити помилки з усіх попередніх обробників.
  app.use(errorHandlerMiddleware);

  return app;
}
