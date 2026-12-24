import 'dotenv/config'; // Завантажуємо .env до читання налаштувань роутерів і пошти
import { createApp } from './createApp';
import connectDB from './db/connect';

const app = createApp();
const port = process.env.PORT || 5000;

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
