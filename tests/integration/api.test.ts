import { fakeStripeAPI } from '../../utils/fakeStripeAPI';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { StatusCodes as HTTP } from 'http-status-codes';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import request from 'supertest';
import { User } from '../../models/User';
import { Token } from '../../models/Token';
import { Product } from '../../models/Product';
import { Review } from '../../models/Review';
import { Order } from '../../models/Order';
import connectDB from '../../db/connect';
import type { sendEmail } from '../../utils/sendEmail';

// Fake поштової скриньки. Зберігаємо листи в пам’яті й читаємо справжні посилання.
type Letter = Parameters<typeof sendEmail>[0];
const inbox = new Map<string, Letter>();
const deliver = jest.fn(async (letter: Letter) => {
  inbox.set(letter.to, letter);
});
jest.doMock('../../utils/sendEmail', () => ({ sendEmail: deliver }));
const payment = jest.fn(fakeStripeAPI);
jest.doMock('../../utils/fakeStripeAPI', () => ({ fakeStripeAPI: payment }));
const { createApp } = jest.requireActual<typeof import('../../createApp')>('../../createApp');

jest.setTimeout(30000);
let mongo: MongoMemoryServer;
let app: ReturnType<typeof createApp>;
const root = '/api/v1';
const auth = root + '/auth';
const users = root + '/users';
const products = root + '/products';
const reviews = root + '/reviews';
const orders = root + '/orders';
const missing = '507f1f77bcf86cd799439011';
const account = { name: 'Ilya', email: 'ilya@example.com', password: 'test-pass' };
const product = { name: 'Desk', description: 'Oak', price: 1250, company: 'ikea', category: 'office' } as const;

beforeAll(async () => {
  jest.replaceProperty(process, 'env', {
    ...process.env, NODE_ENV: 'test', JWT_SECRET: 'local-test-secret',
    FRONTEND_ORIGIN: 'https://shop.example.com',
  });
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY ||
    (existsSync('/usr/bin/mongod') ? '/usr/bin/mongod' : undefined);
  mongo = await MongoMemoryServer.create({ binary: { systemBinary, version: process.env.MONGOMS_VERSION || '8.0.40' } });
  await connectDB(mongo.getUri('shop_test') + '?serverSelectionTimeoutMS=5000');
  await Promise.all([User.init(), Token.init(), Product.init(), Review.init(), Order.init()]);
}, 120000);

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Token.deleteMany({}), Product.deleteMany({}),
    Review.deleteMany({}), Order.deleteMany({})]);
  inbox.clear();
  deliver.mockClear();
  payment.mockClear();
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
  jest.restoreAllMocks();
});

function tokenFromEmail(email: string) {
  const html = inbox.get(email)?.html;
  const href = html?.match(/href="([^"]+)"/)?.[1];
  if (!href) throw new Error('Missing email link');
  const url = new URL(href.replaceAll('&amp;', '&'));
  expect(url.searchParams.get('email')).toBe(email);
  return url.searchParams.get('token')!;
}

async function signIn(role: 'admin' | 'user', email = role + '@example.com') {
  const user = await User.create({ ...account, email, role, isVerified: true });
  const agent = request.agent(app);
  await agent.post(auth + '/login').send({ email, password: account.password }).expect(HTTP.OK);
  return { agent, id: user.id, email };
}

it('handles unknown routes and invalid product IDs', async () => {
  await request(app).get(root + '/missing').expect(HTTP.NOT_FOUND, 'Route does not exist');
  await request(app).get(products + '/invalid').expect(HTTP.NOT_FOUND);
});

describe('accounts and sessions', () => {
  const { email, password } = account;
  const login = { email, password };

  it('verifies the first account, renews access and revokes the refresh session on logout', async () => {
    const client = request.agent(app);
    await client.post(auth + '/register').send(account).expect(HTTP.CREATED);
    const verificationToken = tokenFromEmail(email);
    const stored = await User.findOne({ email }).select('+password').orFail();
    expect(stored.password).not.toBe(password);
    expect(await stored.comparePassword(password)).toBe(true);
    expect(stored.toJSON()).not.toHaveProperty('password');
    expect(stored.toJSON()).not.toHaveProperty('verificationToken');
    await client.post(auth + '/login').send(login).expect(HTTP.UNAUTHORIZED);
    await client.post(auth + '/register').send({ ...account, password: 'wrong-password' }).expect(HTTP.BAD_REQUEST);
    await client.post(auth + '/register').send(account).expect(HTTP.OK);
    expect(tokenFromEmail(email)).toBe(verificationToken);
    const verify = { email, verificationToken };
    await client.post(auth + '/verify-email').send(verify).expect(HTTP.OK);
    await client.post(auth + '/verify-email').send(verify).expect(HTTP.UNAUTHORIZED);
    await client.post(auth + '/register').send(account).expect(HTTP.BAD_REQUEST);
    const response = await client.post(auth + '/login').send(login).expect(HTTP.OK);
    expect(response.body.user).toEqual({ name: account.name, role: 'admin', userId: stored.id });
    const cookies = response.get('Set-Cookie')!;
    expect(cookies).toHaveLength(2);
    expect(cookies).toEqual(expect.arrayContaining([
      expect.stringMatching(/^accessToken=s%3A.*HttpOnly/),
      expect.stringMatching(/^refreshToken=s%3A.*HttpOnly/),
    ]));
    const refresh = cookies.find(c => c.startsWith('refreshToken='))!.split(';')[0];
    await request(app).get(users + '/showMe').set('Cookie', refresh)
      .expect(HTTP.OK).expect('Set-Cookie', /accessToken=/);
    await client.post(auth + '/login').send(login).expect(HTTP.OK);
    expect(await Token.countDocuments()).toBe(1);
    await client.delete(auth + '/logout').expect(HTTP.OK).expect('Cache-Control', 'no-store');
    expect(await Token.countDocuments()).toBe(0);
    await client.get(users + '/showMe').expect(HTTP.UNAUTHORIZED);
    await request(app).get(users + '/showMe').set('Cookie', refresh).expect(HTTP.UNAUTHORIZED);
    await client.get(auth + '/logout').expect(HTTP.OK);
  });

  it('assigns subsequent accounts the user role and replaces a missing verification token', async () => {
    await signIn('admin');
    await request(app).post(auth + '/register').send({ ...account, role: 'admin' }).expect(HTTP.BAD_REQUEST);
    await request(app).post(auth + '/register').send(account).expect(HTTP.CREATED);
    const user = await User.findOne({ email }).orFail();
    expect(user.role).toBe('user');
    await User.updateOne({ email }, { $unset: { verificationToken: 1 } });
    await request(app).post(auth + '/register').send(account).expect(HTTP.OK);
    expect(tokenFromEmail(email)).toMatch(/^[a-f0-9]{80}$/);
    await expect(User.create(account)).rejects.toMatchObject({ code: 11000 });
  });

  it('rejects unknown accounts, bad passwords and disabled sessions', async () => {
    await request(app).post(auth + '/login').send(login).expect(HTTP.UNAUTHORIZED);
    await signIn('user', email);
    await request(app).post(auth + '/login').send({ email, password: 'wrong' }).expect(HTTP.UNAUTHORIZED);
    await Token.updateOne({}, { isValid: false });
    await request(app).post(auth + '/login').send(login).expect(HTTP.UNAUTHORIZED);
  });

  it('stores a hash and accepts a reset link only once', async () => {
    await signIn('user', email);
    const forgot = auth + '/forgot-password';
    const unknown = await request(app).post(forgot).send({ email: 'unknown@example.com' }).expect(HTTP.OK);
    expect(inbox.size).toBe(0);
    const known = await request(app).post(forgot).send({ email }).expect(HTTP.OK);
    expect(known.body).toEqual(unknown.body);
    const token = tokenFromEmail(email);
    const stored = await User.findOne({ email }).select('+passwordToken').orFail();
    expect(stored.passwordToken).toBe(createHash('sha256').update(token).digest('hex'));
    const reset = { email, token, password: 'new-password' };
    await request(app).post(auth + '/reset-password').send(reset).expect(HTTP.OK);
    await request(app).post(auth + '/reset-password').send(reset).expect(HTTP.BAD_REQUEST);
    await request(app).post(auth + '/login').send(login).expect(HTTP.UNAUTHORIZED);
    await request(app).post(auth + '/login').send({ email, password: reset.password }).expect(HTTP.OK);
  });

  it('rejects expired reset links and hides delivery failures', async () => {
    await signIn('user', email);
    const forgot = auth + '/forgot-password';
    const response = await request(app).post(forgot).send({ email }).expect(HTTP.OK);
    await User.updateOne({ email }, { passwordTokenExpirationDate: new Date(0) });
    await request(app).post(auth + '/reset-password')
      .send({ email, token: tokenFromEmail(email), password: 'new-password' }).expect(HTTP.BAD_REQUEST);
    deliver.mockRejectedValueOnce(new Error('SMTP unavailable'));
    const failed = await request(app).post(forgot).send({ email }).expect(HTTP.OK);
    expect(failed.body).toEqual(response.body);
  });

  it('limits profile access and only publishes a changed email after verification', async () => {
    const admin = await signIn('admin');
    const { agent, id } = await signIn('user', email);
    await agent.get(users).expect(HTTP.FORBIDDEN);
    const list = await admin.agent.get(users).expect(HTTP.OK);
    expect(list.body.users.map((u: { email: string }) => u.email)).toEqual([email]);
    await agent.get(users + '/' + admin.id).expect(HTTP.FORBIDDEN);
    await agent.get(users + '/' + missing).expect(HTTP.NOT_FOUND);
    const profile = users + '/' + id;
    const update = users + '/updateUser';
    const name = 'Updated';
    await agent.patch(update).send({ email: admin.email, name }).expect(HTTP.BAD_REQUEST);
    await agent.patch(update).send({ email, name }).expect(HTTP.OK);
    expect(inbox.size).toBe(0);
    const newEmail = 'changed@example.com';
    await agent.patch(update).send({ email: newEmail, name }).expect(HTTP.OK);
    const verificationToken = tokenFromEmail(newEmail);
    await agent.patch(update).send({ email: newEmail, name }).expect(HTTP.OK);
    expect(tokenFromEmail(newEmail)).toBe(verificationToken);
    const current = (await agent.get(profile).expect(HTTP.OK)).body.user;
    expect(current).toMatchObject({ name, email });
    for (const field of ['password', 'pendingEmail', 'verificationToken']) {
      expect(current).not.toHaveProperty(field);
    }
    await agent.post(auth + '/verify-email').send({ email: newEmail, verificationToken }).expect(HTTP.OK);
    expect((await agent.get(profile)).body.user.email).toBe(newEmail);
  });

  it('requires the previous password before saving a new one', async () => {
    const { agent } = await signIn('user', email);
    const url = users + '/updateUserPassword';
    const newPassword = 'replaced-password';
    await agent.patch(url).send({ oldPassword: 'wrong', newPassword }).expect(HTTP.UNAUTHORIZED);
    await agent.patch(url).send({ oldPassword: password, newPassword }).expect(HTTP.OK);
    await agent.post(auth + '/login').send({ email, password: newPassword }).expect(HTTP.OK);
  });
});

describe('catalog and reviews', () => {
  it('restricts product writes to admins and returns the updated document', async () => {
    const admin = await signIn('admin');
    const { agent } = await signIn('user');
    await request(app).post(products).send(product).expect(HTTP.UNAUTHORIZED);
    await agent.post(products).send(product).expect(HTTP.FORBIDDEN);
    await admin.agent.post(products).send({ ...product, price: -1 }).expect(HTTP.BAD_REQUEST);
    const result = await admin.agent.post(products).send(product).expect(HTTP.CREATED);
    expect(result.body.product).toMatchObject({ ...product, user: admin.id });
    const url = products + '/' + result.body.product._id;
    await agent.patch(url).send({ price: 1 }).expect(HTTP.FORBIDDEN);
    await agent.delete(url).expect(HTTP.FORBIDDEN);
    const updated = await admin.agent.patch(url).send({ price: 1500 }).expect(HTTP.OK);
    expect(updated.body.product.price).toBe(1500);
    const catalog = await request(app).get(products).expect(HTTP.OK);
    expect(catalog.body.count).toBe(1);
    expect(catalog.body.products[0].price).toBe(1500);
    await admin.agent.delete(url).expect(HTTP.OK);
    await request(app).get(url).expect(HTTP.NOT_FOUND);
    await admin.agent.patch(url).send({ price: 1 }).expect(HTTP.NOT_FOUND);
    await admin.agent.delete(url).expect(HTTP.NOT_FOUND);
  });

  it('rejects missing, non-image and oversized uploads', async () => {
    const { agent } = await signIn('admin');
    const url = products + '/uploadImage';
    await agent.post(url).expect(HTTP.BAD_REQUEST);
    await agent.post(url).attach('image', Buffer.from('text'), 'test.txt').expect(HTTP.BAD_REQUEST);
    await agent.post(url).attach('image', Buffer.alloc(1024 * 1024 + 1), 'big.png')
      .expect(HTTP.REQUEST_TOO_LONG);
  });

  it('enforces one review per author and recalculates ratings after writes and deletes', async () => {
    const admin = await signIn('admin');
    const buyer = await signIn('user');
    const other = await signIn('user', 'other@example.com');
    const item = await Product.create({ ...product, user: admin.id });
    const url = products + '/' + item.id;
    const body = { product: item.id, rating: 5, title: 'Great', comment: 'Solid desk' };
    const summary = async (averageRating: number, numOfReviews: number) => {
      const response = await request(app).get(url).expect(HTTP.OK);
      expect(response.body.product).toMatchObject({ averageRating, numOfReviews });
      expect(response.body.product.reviews).toHaveLength(numOfReviews);
    };
    await buyer.agent.post(reviews).send({ ...body, product: missing }).expect(HTTP.NOT_FOUND);
    const first = await buyer.agent.post(reviews).send(body).expect(HTTP.CREATED);
    expect(first.body.review.user).toBe(buyer.id);
    const firstUrl = reviews + '/' + first.body.review._id;
    await buyer.agent.post(reviews).send(body).expect(HTTP.BAD_REQUEST);
    const second = await other.agent.post(reviews).send({ ...body, rating: 2 }).expect(HTTP.CREATED);
    await summary(3.5, 2);
    const list = await request(app).get(reviews).expect(HTTP.OK);
    expect(list.body.reviews[0].product.name).toBe(product.name);
    expect((await request(app).get(url + '/reviews')).body.count).toBe(2);
    await other.agent.patch(firstUrl).send({ rating: 1 }).expect(HTTP.FORBIDDEN);
    await other.agent.delete(firstUrl).expect(HTTP.FORBIDDEN);
    await buyer.agent.patch(firstUrl).send({ rating: 4, title: 'Good', comment: 'Updated' }).expect(HTTP.OK);
    expect((await request(app).get(firstUrl)).body.review.title).toBe('Good');
    await summary(3, 2);
    await buyer.agent.patch(firstUrl).send({ title: 'Four stars' }).expect(HTTP.OK);
    await buyer.agent.patch(firstUrl).send({ rating: 4 }).expect(HTTP.OK);
    await buyer.agent.delete(firstUrl).expect(HTTP.OK);
    await summary(2, 1);
    await admin.agent.delete(reviews + '/' + second.body.review._id).expect(HTTP.OK);
    await summary(0, 0);
    await request(app).get(firstUrl).expect(HTTP.NOT_FOUND);
    await buyer.agent.patch(firstUrl).send({ rating: 5 }).expect(HTTP.NOT_FOUND);
    await buyer.agent.delete(firstUrl).expect(HTTP.NOT_FOUND);
    await buyer.agent.post(reviews).send(body).expect(HTTP.CREATED);
    await admin.agent.delete(url).expect(HTTP.OK);
    expect(await Review.countDocuments({ product: item.id })).toBe(0);
  });
});

describe('orders', () => {
  it('uses catalog prices from registration through checkout and restricts order access', async () => {
    const admin = await signIn('admin');
    const other = await signIn('user');
    const buyer = request.agent(app);
    const { email, password } = account;
    await buyer.post(auth + '/register').send(account).expect(HTTP.CREATED);
    await buyer.post(auth + '/verify-email').send({ email, verificationToken: tokenFromEmail(email) }).expect(HTTP.OK);
    const login = await buyer.post(auth + '/login').send({ email, password }).expect(HTTP.OK);
    const desk = await Product.create({ ...product, user: admin.id });
    const chair = await Product.create({ ...product, name: 'Chair', price: 500, user: admin.id });
    const items = [
      { product: desk.id, amount: 2, price: 1 },
      { product: chair.id, amount: 3 },
    ];
    const created = await buyer.post(orders).send({ items, tax: 200, shippingFee: 100 }).expect(HTTP.CREATED);
    const { order, clientSecret } = created.body;
    expect(order).toMatchObject({
      subtotal: 4000, total: 4300, status: 'pending', user: login.body.user.userId, clientSecret,
    });
    expect(order.orderItems[0]).toMatchObject({ price: 1250, name: 'Desk', amount: 2 });
    expect(payment).toHaveBeenCalledTimes(1);
    expect(payment).toHaveBeenCalledWith({ amount: 4300, currency: 'usd' });
    const url = orders + '/' + order._id;
    await buyer.get(orders).expect(HTTP.FORBIDDEN);
    expect((await admin.agent.get(orders).expect(HTTP.OK)).body.count).toBe(1);
    expect((await buyer.get(orders + '/showAllMyOrders')).body.count).toBe(1);
    expect((await other.agent.get(orders + '/showAllMyOrders')).body.count).toBe(0);
    await other.agent.get(url).expect(HTTP.FORBIDDEN);
    await other.agent.patch(url).send({ paymentIntentId: 'other' }).expect(HTTP.FORBIDDEN);
    await buyer.get(orders + '/' + missing).expect(HTTP.NOT_FOUND);
    await buyer.patch(url).send({}).expect(HTTP.BAD_REQUEST);
    await buyer.patch(url).send({ paymentIntentId: 'pi_test' }).expect(HTTP.OK);
    const paid = await admin.agent.get(url).expect(HTTP.OK);
    expect(paid.body.order).toMatchObject({ status: 'paid', paymentIntentId: 'pi_test' });
  });

  it('does not charge or save invalid carts or missing products', async () => {
    const { agent } = await signIn('user');
    const cart = { tax: 0, shippingFee: 0 };
    for (const items of [[], [{ product: missing, amount: 0 }], [{ product: missing, amount: '1' }]]) {
      await agent.post(orders).send({ ...cart, items }).expect(HTTP.BAD_REQUEST);
    }
    await agent.post(orders).send({ ...cart, items: [{ product: missing, amount: 1 }] }).expect(HTTP.NOT_FOUND);
    expect(payment).not.toHaveBeenCalled();
    expect(await Order.countDocuments()).toBe(0);
  });
});

describe('validation and concurrent updates', () => {
  it.each([
    ['register', { ...account, password: 'short' }],
    ['login', { email: account.email }],
    ['verify-email', { email: account.email, verificationToken: 'invalid' }],
    ['forgot-password', { email: 'invalid' }],
    ['reset-password', { email: account.email, token: 'invalid', password: 'new-password' }],
  ] as const)('returns a validation error for invalid %s data', async (path, body) => {
    await request(app).post(auth + '/' + path).send(body).expect(HTTP.BAD_REQUEST);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('allows only one of two simultaneous reset attempts to succeed', async () => {
    const { email } = await signIn('user');
    await request(app).post(auth + '/forgot-password').send({ email }).expect(HTTP.OK);
    const token = tokenFromEmail(email);
    const passwords = ['first-password', 'second-password'];
    const responses = await Promise.all(passwords.map(password =>
      request(app).post(auth + '/reset-password').send({ email, token, password })
    ));
    expect(responses.map(r => r.status).sort()).toEqual([HTTP.OK, HTTP.BAD_REQUEST]);
    const winner = responses.findIndex(r => r.status === HTTP.OK);
    await request(app).post(auth + '/login').send({ email, password: passwords[winner] }).expect(HTTP.OK);
  });

  it('handles a stale session when the profile has been deleted', async () => {
    const { agent, id, email } = await signIn('user');
    await User.deleteOne({ _id: id });
    await agent.patch(users + '/updateUser').send({ name: 'New', email }).expect(HTTP.NOT_FOUND);
    await agent.patch(users + '/updateUserPassword')
      .send({ oldPassword: account.password, newPassword: 'new-password' }).expect(HTTP.UNAUTHORIZED);
  });
});

it('recovers from duplicate-key conflicts during signup and session creation', async () => {
  const { email, password } = account;
  const duplicate = Object.assign(new Error('Duplicate key'), { code: 11000 });
  // Імітуємо інший запит, який вставив запис між пошуком і записом.
  const insertUser = User.create.bind(User);
  const create = jest.spyOn(User, 'create').mockImplementationOnce(async () => {
    await insertUser({ ...account, verificationToken: 'a'.repeat(80) });
    throw duplicate;
  });
  try {
    await request(app).post(auth + '/register').send(account).expect(HTTP.OK);
    expect(tokenFromEmail(email)).toBe('a'.repeat(80));
    expect(await User.countDocuments()).toBe(1);
  } finally {
    create.mockRestore();
  }

  const user = await User.findOneAndUpdate({ email }, { isVerified: true }).orFail();
  const upsert = jest.spyOn(Token, 'findOneAndUpdate').mockImplementationOnce(() => {
    // Mongoose повертає запит, тож перехоплюємо помилку до виконання запиту.
    throw duplicate;
  });
  const lookup = jest.spyOn(Token, 'findOne').mockImplementationOnce(() => Token.findOne({ _id: null }));
  try {
    await Token.create({ _id: user._id, user: user._id, refreshToken: 'existing', ip: '127.0.0.1', userAgent: 'test' });
    await request(app).post(auth + '/login').send({ email, password }).expect(HTTP.OK);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(await Token.countDocuments()).toBe(1);
  } finally {
    upsert.mockRestore();
    lookup.mockRestore();
  }
});

it('logs requests in development mode', async () => {
  const env = jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'development' });
  const output = jest.spyOn(process.stdout, 'write').mockReturnValue(true);
  try {
    await request(createApp()).get(root + '/unknown').expect(HTTP.NOT_FOUND);
    expect(output).toHaveBeenCalledWith(expect.stringContaining('GET /api/v1/unknown 404'));
  } finally {
    output.mockRestore();
    env.restore();
  }
});
