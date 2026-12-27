import bcrypt from 'bcryptjs';
import { env } from './config/env';
import { mongooseRepositories, mongoUnitOfWork } from './db/transaction';
import { mongooseAuth } from './modules/auth/auth.repository';
import { createAuthService } from './modules/auth/auth.service';
import { createUserService } from './modules/users/user.service';
import { createOrderService } from './modules/orders/order.service';
import { createProductService } from './modules/products/product.service';
import { createReviewService } from './modules/reviews/review.service';
import type { PasswordHasher } from './shared/password';
import { fakeStripeAPI } from './shared/utils/fakeStripeAPI';
import { readToken, sessionIdFor } from './shared/utils/jwt';
import { sendVerificationEmail } from './shared/utils/sendVerificationEmail';
import { sendResetPasswordEmail } from './shared/utils/sendResetPasswordEmail';

// Тут обираємо реалізації для HTTP-сервера та CLI.
export const repositories = mongooseRepositories(null);
const passwords: PasswordHasher = {
  hash: password => bcrypt.hash(password, 10),
  compare: (password, hash) => bcrypt.compare(password, hash),
};
const sendVerification = (email: string, verificationToken: string) =>
  sendVerificationEmail({ email, verificationToken, origin: env.FRONTEND_ORIGIN });

export const userService = createUserService(repositories.users, mongoUnitOfWork, {
  passwords,
  sendVerification,
});
export const authService = createAuthService(mongooseAuth, repositories.tokens, {
  passwords,
  sendVerification,
  readToken,
  sessionIdFor,
  replacePassword: userService.replacePassword,
  sendReset: (email, token) =>
    sendResetPasswordEmail({ email, token, origin: env.FRONTEND_ORIGIN }),
});
export const productService = createProductService(repositories, mongoUnitOfWork);
export const reviewService = createReviewService(repositories.reviews, mongoUnitOfWork);
export const orderService = createOrderService(repositories.orders, mongoUnitOfWork, {
  payment: fakeStripeAPI,
  taxPercent: env.TAX_PERCENT,
  shippingFee: env.SHIPPING_FEE_CENTS,
});
