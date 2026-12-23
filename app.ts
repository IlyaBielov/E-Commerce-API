require('dotenv').config(); // Завантажуємо .env до читання PORT і MONGO_URL
require('express-async-errors'); // Передає помилки з async-обробників в errorHandler

const express = require('express');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const fileUpload = require('express-fileupload');

const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const xss = require('xss-clean');
const mongoSanitize = require('express-mongo-sanitize');
const cors = require('cors');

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

const port = process.env.PORT || 5000;

const connectDB = require('./db/connect');

const authRouter = require('./routes/authRoutes');
const userRouter = require('./routes/userRoutes');
const { productRouter } = require('./routes/productRoutes');
const { reviewRouter } = require('./routes/reviewRoutes');
const { orderRouter } = require('./routes/orderRoutes');

const notFoundMiddleware = require('./middleware/not-found');
const errorHandlerMiddleware = require('./middleware/error-handler');

app.use(morgan('tiny')); // Логуємо запити, навіть якщо розбір JSON завершиться помилкою
app.use(express.json()); // Розбирає JSON у req.body до виклику маршруту
// Після перевірки підпису cookie доступна в req.signedCookies.token.
app.use(cookieParser(process.env.JWT_SECRET));

app.use(express.static(require('path').join(__dirname, 'public')));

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

const start = async () => {
  try {
    // Починаємо приймати запити лише після підключення до MongoDB.
    await connectDB(process.env.MONGO_URL);

    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
    });
  } catch (error) {
    console.log(error);
  }
};

start();
