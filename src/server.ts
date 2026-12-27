import 'dotenv/config';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { env } from './config/env';
import { createApp } from './app';
import connectDB from './db/connect';

function reportFailure(message: string, error: unknown) {
  process.exitCode = 1;
  console.error(message, env.NODE_ENV === 'production' ? '' : error);
}

async function disconnect() {
  try {
    await mongoose.disconnect();
  } catch (error) {
    reportFailure('MongoDB disconnect failed', error);
  }
}

async function start() {
  try {
    await connectDB(env.MONGO_URL);
    const server = createApp().listen(env.PORT);
    await once(server, 'listening');
    console.log(`Server listening on port ${env.PORT}`);

    // Спочатку завершуємо активні HTTP-запити, потім закриваємо MongoDB.
    const shutdown = () => {
      process.off('SIGINT', shutdown);
      process.off('SIGTERM', shutdown);
      const timeout = setTimeout(() => server.closeAllConnections(), 10000);
      timeout.unref();
      server.close(() => {
        clearTimeout(timeout);
        void disconnect();
      });
    };

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    reportFailure('Server startup failed', error);
    await disconnect();
  }
}

void start();
