import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '../config/env';
import connectDB from '../db/connect';
import { userService } from '../services';
import { NotFoundError } from '../shared/errors';

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error('Usage: npm run admin:promote -- email@example.com');
    process.exitCode = 1;
    return;
  }
  try {
    await connectDB(env.MONGO_URL);
    await userService.promoteAdmin(email);
    console.log('Administrator role granted. Sign in again.');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(
    error instanceof NotFoundError ? error.message : 'Could not grant administrator role.'
  );
  process.exitCode = 1;
});
