import { expect, it, jest } from '@jest/globals';
import { createAuthService } from '../../src/modules/auth/auth.service';
import { createUserService } from '../../src/modules/users/user.service';
import { createProductService } from '../../src/modules/products/product.service';
import { createReviewService } from '../../src/modules/reviews/review.service';
import type { UnitOfWork } from '../../src/shared/unitOfWork';
import { memoryStore } from '../support/memory';

const buyer = { name: 'Buyer', userId: 'buyer', role: 'user' } as const;
const desk = {
  name: 'Desk',
  price: 100,
  category: 'office',
  company: 'ikea',
  description: 'Oak',
} as const;
const comment = { rating: 5, title: 'Great', comment: 'Solid' };
const account = { email: 'shop@example.com', name: 'Buyer', password: 'test-password' };

function accounts() {
  const store = memoryStore();
  const passwords = {
    hash: async (value: string) => 'test:' + value,
    compare: async (value: string, hash: string) => hash === 'test:' + value,
  };
  const sendVerification = jest.fn(async (_email: string, _token: string) => {});
  const sendReset = jest.fn(async (_email: string, _token: string) => {});
  const deps = { passwords, sendVerification };
  const users = createUserService(store.repositories.users, store.unit, deps);
  const auth = createAuthService(store.auth, store.repositories.tokens, {
    ...deps,
    sendReset,
    replacePassword: users.replacePassword,
    readToken: () => null,
    sessionIdFor: () => 'session',
  });
  return { ...store, users, auth, sendVerification, sendReset, deps };
}

it('uses plain profiles and revokes the session after a single-use reset', async () => {
  const { auth, users, sendVerification, sendReset, repositories } = accounts();
  await auth.register(account);
  await auth.verifyEmail({
    email: account.email,
    verificationToken: sendVerification.mock.calls[0][1],
  });
  const { user } = await auth.login(account, { ip: 'localhost', userAgent: 'test' });
  expect(await repositories.tokens.findActive(user.userId)).toBeTruthy();
  expect(await users.getSingleUser(user.userId, user)).not.toHaveProperty('passwordHash');
  await auth.forgotPassword(account);
  const reset = { email: account.email, token: sendReset.mock.calls[0][1], password: 'updated' };
  await auth.resetPassword(reset);
  await expect(auth.resetPassword(reset)).rejects.toThrow('Invalid or expired');
  expect(await repositories.tokens.findActive(user.userId)).toBeNull();
  await expect(auth.login(reset, { ip: 'localhost', userAgent: 'test' })).resolves.toMatchObject({
    user,
  });
});

it('rejects a password change if another write won between the read and the transaction', async () => {
  const { auth, unit, repositories, deps, state } = accounts();
  await auth.register(account);
  const [row] = state.users.values();
  const raced: UnitOfWork = {
    execute: work => {
      row.passwordHash = 'another-hash';
      return unit.execute(work);
    },
  };
  const users = createUserService(repositories.users, raced, deps);
  await expect(
    users.updateUserPassword({ oldPassword: account.password, newPassword: 'updated' }, row.id)
  ).rejects.toThrow('Invalid Credentials');
  expect(state.users.get(row.id)?.passwordHash).toBe('another-hash');
});

it('does not commit a password change if revocation fails', async () => {
  const { auth, unit, repositories, deps, state } = accounts();
  await auth.register(account);
  const [row] = state.users.values();
  const broken: UnitOfWork = {
    execute: work =>
      unit.execute(tx => {
        tx.tokens.revokeAll = async () => {
          throw new Error('revoke failed');
        };
        return work(tx);
      }),
  };
  const users = createUserService(repositories.users, broken, deps);
  await expect(
    users.updateUserPassword({ oldPassword: account.password, newPassword: 'updated' }, row.id)
  ).rejects.toThrow('revoke failed');
  expect(state.users.get(row.id)?.passwordHash).toBe('test:' + account.password);
});

it('updates ratings and cascades product deletion without model hooks', async () => {
  const { repositories, unit } = memoryStore();
  const products = createProductService(repositories, unit);
  const reviews = createReviewService(repositories.reviews, unit);
  const { id: product } = await products.createProduct(desk, 'seller');
  const review = await reviews.createReview({ ...comment, product }, buyer.userId);
  await reviews.updateReview(review.id, { rating: 3 }, buyer);
  expect(await products.getSingleProduct(product)).toMatchObject({
    averageRating: 3,
    numOfReviews: 1,
  });
  await reviews.deleteReview(review.id, buyer);
  expect(await products.getSingleProduct(product)).toMatchObject({
    averageRating: 0,
    numOfReviews: 0,
  });
  await reviews.createReview({ ...comment, product }, buyer.userId);
  await products.deleteProduct(product);
  expect(await reviews.getSingleProductReviews(product)).toEqual([]);
  expect(await repositories.products.findById(product)).toBeNull();
});

it('rolls back a new review when the rating cannot be written', async () => {
  const { repositories, unit } = memoryStore();
  const { id: product } = await repositories.products.create({ ...desk, user: 'seller' });
  const broken: UnitOfWork = {
    execute: work =>
      unit.execute(tx => {
        tx.products.updateRating = async () => {
          throw new Error('rating failed');
        };
        return work(tx);
      }),
  };
  const reviews = createReviewService(repositories.reviews, broken);
  await expect(reviews.createReview({ ...comment, product }, buyer.userId)).rejects.toThrow(
    'rating failed'
  );
  expect(await repositories.reviews.findByProduct(product)).toEqual([]);
});

it('does not publish an obsolete link if the profile changed during an email update', async () => {
  const { auth, users, state, sendVerification, repositories } = accounts();
  await auth.register(account);
  await auth.verifyEmail({
    email: account.email,
    verificationToken: sendVerification.mock.calls[0][1],
  });
  const [row] = state.users.values();
  const check = repositories.users.emailExists;
  repositories.users.emailExists = async email => {
    row.pendingEmail = 'another@example.com';
    row.verificationToken = 'a'.repeat(80);
    return check(email);
  };
  await expect(
    users.updateUser({ email: 'new@example.com', name: 'Buyer' }, row.id)
  ).rejects.toThrow('Profile changed');
  expect(sendVerification).toHaveBeenCalledTimes(1);
  expect(row.pendingEmail).toBe('another@example.com');
});
