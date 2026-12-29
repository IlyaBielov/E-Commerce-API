import bcrypt from 'bcryptjs';
import { env } from '../../src/config/env';
import { fakeStripeAPI } from '../../src/shared/utils/fakeStripeAPI';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { StatusCodes as HTTP } from 'http-status-codes';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { User } from '../../src/modules/users/user.model';
import { Token } from '../../src/shared/sessions/token.model';
import { Product } from '../../src/modules/products/product.model';
import { Review } from '../../src/modules/reviews/review.model';
import { Order } from '../../src/modules/orders/order.model';
import connectDB from '../../src/db/connect';
import type { sendEmail } from '../../src/shared/utils/sendEmail';

// Fake поштової скриньки. Зберігаємо листи в пам’яті й читаємо справжні посилання.
type Letter = Parameters<typeof sendEmail>[0];
const inbox = new Map<string, Letter>();
const deliver = jest.fn(async (letter: Letter) => {
  inbox.set(letter.to, letter);
});
jest.doMock('../../src/shared/utils/sendEmail', () => ({ sendEmail: deliver }));
const payment = jest.fn(fakeStripeAPI);
jest.doMock('../../src/shared/utils/fakeStripeAPI', () => ({ fakeStripeAPI: payment }));
const { userService, repositories, reviewService } =
  jest.requireActual<typeof import('../../src/services')>('../../src/services');
const { promoteAdmin, updateUser, updateUserPassword } = userService;
const { createApp } = jest.requireActual<typeof import('../../src/app')>('../../src/app');

jest.setTimeout(30000);
let mongo: MongoMemoryReplSet;
let app: ReturnType<typeof createApp>;
const root = '/api/v1';
const auth = root + '/auth';
const users = root + '/users';
const products = root + '/products';
const reviews = root + '/reviews';
const orders = root + '/orders';
const missing = '507f1f77bcf86cd799439011';
const account = { name: 'Ilya', email: 'ilya@example.com', password: 'test-pass' };
const storedAccount = { ...account, password: bcrypt.hashSync(account.password, 4) };
const product = {
  name: 'Desk',
  description: 'Oak',
  price: 1250,
  company: 'ikea',
  category: 'office',
} as const;

beforeAll(async () => {
  const systemBinary =
    process.env.MONGOMS_SYSTEM_BINARY ||
    (existsSync('/usr/bin/mongod') ? '/usr/bin/mongod' : undefined);
  mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    binary: { systemBinary, version: process.env.MONGOMS_VERSION || '8.0.40' },
  });
  await connectDB(mongo.getUri('shop_test'));
  expect(
    (await Order.listIndexes()).some(index => index.key.paymentIntentId === 1 && index.unique)
  ).toBe(true);
}, 120000);

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Token.deleteMany({}),
    Product.deleteMany({}),
    Review.deleteMany({}),
    Order.deleteMany({}),
  ]);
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
  const user = await User.create({ ...storedAccount, email, role, isVerified: true });
  const agent = request.agent(app);
  await agent
    .post(auth + '/login')
    .send({ email, password: account.password })
    .expect(HTTP.OK);
  return { agent, id: user.id, email };
}

it('handles unknown routes and invalid product IDs', async () => {
  await request(app)
    .get(root + '/missing')
    .expect(HTTP.NOT_FOUND, 'Route does not exist');
  await request(app)
    .get(products + '/invalid')
    .expect(HTTP.NOT_FOUND);
});

describe('accounts and sessions', () => {
  const { email, password } = account;
  const login = { email, password };

  it('verifies the first account, renews access and revokes the refresh session on logout', async () => {
    const client = request.agent(app);
    await client
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.CREATED);
    const verificationToken = tokenFromEmail(email);
    const stored = await User.findOne({ email }).select('+password').orFail();
    expect(stored.password).not.toBe(password);
    expect(await bcrypt.compare(password, stored.password)).toBe(true);
    expect(stored.toJSON()).not.toHaveProperty('password');
    expect(stored.toJSON()).not.toHaveProperty('verificationToken');
    await client
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.UNAUTHORIZED);
    await client
      .post(auth + '/register')
      .send({ ...account, password: 'wrong-password' })
      .expect(HTTP.BAD_REQUEST);
    await client
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.OK);
    expect(tokenFromEmail(email)).toBe(verificationToken);
    const verify = { email, verificationToken };
    await client
      .post(auth + '/verify-email')
      .send(verify)
      .expect(HTTP.OK);
    await client
      .post(auth + '/verify-email')
      .send(verify)
      .expect(HTTP.UNAUTHORIZED);
    await client
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.BAD_REQUEST);
    const response = await client
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.OK);
    expect(response.body.user).toEqual({ name: account.name, role: 'user', userId: stored.id });
    const cookies = response.get('Set-Cookie')!;
    expect(cookies).toHaveLength(2);
    expect(cookies).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^accessToken=s%3A.*HttpOnly/),
        expect.stringMatching(/^refreshToken=s%3A.*HttpOnly/),
      ])
    );
    const refresh = cookies.find(c => c.startsWith('refreshToken='))!.split(';')[0];
    await request(app)
      .get(users + '/showMe')
      .set('Cookie', refresh)
      .expect(HTTP.OK)
      .expect('Set-Cookie', /accessToken=/);
    await client
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.OK);
    expect(await Token.countDocuments()).toBe(1);
    await client
      .delete(auth + '/logout')
      .expect(HTTP.OK)
      .expect('Cache-Control', 'no-store');
    expect(await Token.countDocuments()).toBe(0);
    await client.get(users + '/showMe').expect(HTTP.UNAUTHORIZED);
    await request(app)
      .get(users + '/showMe')
      .set('Cookie', refresh)
      .expect(HTTP.UNAUTHORIZED);
    await client.get(auth + '/logout').expect(HTTP.OK);
    const access = cookies.find(c => c.startsWith('accessToken='))!.split(';')[0];
    await request(app)
      .get(users + '/showMe')
      .set('Cookie', access)
      .expect(HTTP.UNAUTHORIZED);
    const fresh = await client
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.OK);
    const freshAccess = fresh
      .get('Set-Cookie')!
      .find(c => c.startsWith('accessToken='))!
      .split(';')[0];
    await request(app)
      .delete(auth + '/logout')
      .set('Cookie', access)
      .expect(HTTP.OK);
    expect(await Token.countDocuments()).toBe(1);
    await request(app)
      .delete(auth + '/logout')
      .set('Cookie', freshAccess)
      .expect(HTTP.OK);
    expect(await Token.countDocuments()).toBe(0);
    await request(app)
      .delete(auth + '/logout')
      .set('Cookie', freshAccess)
      .expect(HTTP.OK);
  });

  it('grants admin only to a verified account and revokes its old session', async () => {
    await request(app)
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.CREATED);
    await expect(promoteAdmin(email)).rejects.toThrow('Verified account not found');
    await request(app)
      .post(auth + '/verify-email')
      .send({ email, verificationToken: tokenFromEmail(email) })
      .expect(HTTP.OK);
    const client = request.agent(app);
    await client
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.OK);
    await promoteAdmin(email);
    await client.get(users + '/showMe').expect(HTTP.UNAUTHORIZED);
    const result = await client
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.OK);
    expect(result.body.user.role).toBe('admin');
  });

  it('assigns subsequent accounts the user role and replaces a missing verification token', async () => {
    await signIn('admin');
    await request(app)
      .post(auth + '/register')
      .send({ ...account, role: 'admin' })
      .expect(HTTP.BAD_REQUEST);
    await request(app)
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.CREATED);
    const user = await User.findOne({ email }).orFail();
    expect(user.role).toBe('user');
    await User.updateOne({ email }, { $unset: { verificationToken: 1 } });
    await request(app)
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.OK);
    expect(tokenFromEmail(email)).toMatch(/^[a-f0-9]{80}$/);
    await expect(User.create(storedAccount)).rejects.toMatchObject({ code: 11000 });
  });

  it('rejects unknown accounts, bad passwords and disabled sessions', async () => {
    await request(app)
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.UNAUTHORIZED);
    await signIn('user', email);
    await request(app)
      .post(auth + '/login')
      .send({ email, password: 'wrong' })
      .expect(HTTP.UNAUTHORIZED);
    await Token.updateOne({}, { isValid: false });
    await request(app)
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.UNAUTHORIZED);
  });

  it('stores a hash and accepts a reset link only once', async () => {
    const { agent: previous } = await signIn('user', email);
    const forgot = auth + '/forgot-password';
    const unknown = await request(app)
      .post(forgot)
      .send({ email: 'unknown@example.com' })
      .expect(HTTP.OK);
    expect(inbox.size).toBe(0);
    const known = await request(app).post(forgot).send({ email }).expect(HTTP.OK);
    expect(known.body).toEqual(unknown.body);
    const token = tokenFromEmail(email);
    const stored = await User.findOne({ email }).select('+passwordToken').orFail();
    expect(stored.passwordToken).toBe(createHash('sha256').update(token).digest('hex'));
    const reset = { email, token, password: 'new-password' };
    await request(app)
      .post(auth + '/reset-password')
      .send(reset)
      .expect(HTTP.OK);
    await previous.get(users + '/showMe').expect(HTTP.UNAUTHORIZED);
    expect(await Token.countDocuments()).toBe(0);
    await request(app)
      .post(auth + '/reset-password')
      .send(reset)
      .expect(HTTP.BAD_REQUEST);
    await request(app)
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.UNAUTHORIZED);
    await request(app)
      .post(auth + '/login')
      .send({ email, password: reset.password })
      .expect(HTTP.OK);
  });

  it('rejects expired reset links and hides delivery failures', async () => {
    await signIn('user', email);
    const forgot = auth + '/forgot-password';
    const response = await request(app).post(forgot).send({ email }).expect(HTTP.OK);
    await User.updateOne({ email }, { passwordTokenExpirationDate: new Date(0) });
    await request(app)
      .post(auth + '/reset-password')
      .send({ email, token: tokenFromEmail(email), password: 'new-password' })
      .expect(HTTP.BAD_REQUEST);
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
    await agent
      .post(auth + '/verify-email')
      .send({ email: newEmail, verificationToken })
      .expect(HTTP.OK);
    expect((await agent.get(profile)).body.user.email).toBe(newEmail);
  });

  it('checks authentication before validating profile and password updates', async () => {
    const { agent } = await signIn('user');
    for (const path of ['/updateUser', '/updateUserPassword']) {
      await request(app)
        .patch(users + path)
        .send({})
        .expect(HTTP.UNAUTHORIZED);
      await agent
        .patch(users + path)
        .send({})
        .expect(HTTP.BAD_REQUEST);
    }
  });

  it('requires the previous password before saving a new one', async () => {
    const { agent } = await signIn('user', email);
    const url = users + '/updateUserPassword';
    const newPassword = 'replaced-password';
    await agent.patch(url).send({ oldPassword: 'wrong', newPassword }).expect(HTTP.UNAUTHORIZED);
    const second = await request(app)
      .post(auth + '/login')
      .send(login)
      .expect(HTTP.OK);
    const cookies = second.get('Set-Cookie')!.map(cookie => cookie.split(';')[0]);
    await agent
      .post(auth + '/forgot-password')
      .send({ email })
      .expect(HTTP.OK);
    await agent.patch(url).send({ oldPassword: password, newPassword }).expect(HTTP.OK);
    expect(
      (await User.findOne({ email }).select('+passwordToken').orFail()).passwordToken
    ).toBeUndefined();
    expect(await Token.countDocuments()).toBe(0);
    await agent.get(users + '/showMe').expect(HTTP.UNAUTHORIZED);
    await agent
      .post(auth + '/login')
      .send({ email, password: newPassword })
      .expect(HTTP.OK);
    for (const cookie of cookies) {
      await request(app)
        .get(users + '/showMe')
        .set('Cookie', cookie)
        .expect(HTTP.UNAUTHORIZED);
    }
  });
});

describe('catalog and reviews', () => {
  it('compresses a large catalog only when the client accepts compression', async () => {
    const { agent } = await signIn('admin');
    const description = 'Oak desk. '.repeat(100);
    await agent
      .post(products)
      .send({ ...product, description })
      .expect(HTTP.CREATED);

    const plain = await request(app)
      .get(products)
      .set('Accept-Encoding', 'identity')
      .expect(HTTP.OK);
    expect(plain.headers['content-encoding']).toBeUndefined();
    const compressed = await request(app)
      .get(products)
      .set('Accept-Encoding', 'gzip')
      .expect('Content-Encoding', 'gzip')
      .expect('Vary', /Accept-Encoding/)
      .expect(HTTP.OK);
    expect(compressed.body).toEqual(plain.body);
  });

  it('escapes JSON on the wire and preserves the original product text', async () => {
    const { agent } = await signIn('admin');
    const description = '<b>Oak & pine</b>';
    await agent
      .post(products)
      .send({ ...product, description })
      .expect(HTTP.CREATED);

    const catalog = await request(app)
      .get(products)
      .expect('Content-Type', /application\/json/)
      .expect(HTTP.OK);
    expect(catalog.text).toContain('\\u003cb\\u003eOak \\u0026 pine\\u003c/b\\u003e');
    expect(catalog.body.products[0].description).toBe(description);
  });

  it('restricts product writes to admins and returns the updated document', async () => {
    const admin = await signIn('admin');
    const { agent } = await signIn('user');
    await request(app).post(products).send(product).expect(HTTP.UNAUTHORIZED);
    await agent.post(products).send(product).expect(HTTP.FORBIDDEN);
    await admin.agent
      .post(products)
      .send({ ...product, price: -1 })
      .expect(HTTP.BAD_REQUEST);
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

  it('serves a decoded image uploaded by the admin', async () => {
    const { agent } = await signIn('admin');
    const response = await agent
      .post(products + '/uploadImage')
      .attach('image', 'public/uploads/example.jpeg')
      .expect(HTTP.OK);
    const url = response.body.image;
    try {
      await request(app)
        .get(url)
        .expect('Content-Type', /image\/jpeg/)
        .expect(HTTP.OK);
    } finally {
      await unlink(join(process.cwd(), 'public', url));
    }
  });

  it('rejects missing, non-image and oversized uploads', async () => {
    const { agent } = await signIn('admin');
    const url = products + '/uploadImage';
    await agent.post(url).expect(HTTP.BAD_REQUEST);
    await agent.post(url).attach('image', Buffer.from('text'), 'test.txt').expect(HTTP.BAD_REQUEST);
    await agent
      .post(url)
      .attach('image', Buffer.alloc(1024 * 1024 + 1), 'big.png')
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
    await buyer.agent
      .post(reviews)
      .send({ ...body, product: missing })
      .expect(HTTP.NOT_FOUND);
    const first = await buyer.agent.post(reviews).send(body).expect(HTTP.CREATED);
    expect(first.body.review.user).toBe(buyer.id);
    const firstUrl = reviews + '/' + first.body.review._id;
    await buyer.agent.post(reviews).send(body).expect(HTTP.BAD_REQUEST);
    const second = await other.agent
      .post(reviews)
      .send({ ...body, rating: 2 })
      .expect(HTTP.CREATED);
    await summary(3.5, 2);
    const list = await request(app).get(reviews).expect(HTTP.OK);
    expect(list.body.reviews[0].product.name).toBe(product.name);
    expect((await request(app).get(url + '/reviews')).body.count).toBe(2);
    await other.agent.patch(firstUrl).send({ rating: 1 }).expect(HTTP.FORBIDDEN);
    await other.agent.delete(firstUrl).expect(HTTP.FORBIDDEN);
    await buyer.agent
      .patch(firstUrl)
      .send({ rating: 4, title: 'Good', comment: 'Updated' })
      .expect(HTTP.OK);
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
    await buyer
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.CREATED);
    await buyer
      .post(auth + '/verify-email')
      .send({ email, verificationToken: tokenFromEmail(email) })
      .expect(HTTP.OK);
    const login = await buyer
      .post(auth + '/login')
      .send({ email, password })
      .expect(HTTP.OK);
    const desk = await Product.create({ ...product, user: admin.id });
    const chair = await Product.create({ ...product, name: 'Chair', price: 500, user: admin.id });
    const items = [
      { product: desk.id, amount: 2, price: 1 },
      { product: chair.id, amount: 3 },
    ];
    const created = await buyer
      .post(orders)
      .send({ items, tax: 200, shippingFee: 100 })
      .expect(HTTP.CREATED);
    const { order, clientSecret } = created.body;
    expect(order).toMatchObject({
      subtotal: 4000,
      tax: 320,
      shippingFee: 100,
      total: 4420,
      status: 'pending',
      user: login.body.user.userId,
      clientSecret,
    });
    expect(order.orderItems[0]).toMatchObject({ price: 1250, name: 'Desk', amount: 2 });
    expect(payment).toHaveBeenCalledTimes(1);
    expect(payment).toHaveBeenCalledWith({ amount: 4420, currency: 'usd' });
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

  it('charges rounded tax once and honors free shipping without client totals', async () => {
    const { agent, id } = await signIn('user');
    const item = await Product.create({
      ...product,
      user: id,
      price: 107,
      inventory: 3,
      freeShipping: true,
    });
    const { body } = await agent
      .post(orders)
      .send({
        items: [
          { product: item.id, amount: 1 },
          { product: item.id.toUpperCase(), amount: 1 },
        ],
      })
      .expect(HTTP.CREATED);
    expect(body.order).toMatchObject({ subtotal: 214, tax: 17, shippingFee: 0, total: 231 });
    expect(body.order.orderItems).toHaveLength(1);
    expect((await Product.findById(item.id).orFail()).inventory).toBe(1);
  });

  it('rolls back the entire cart if one product is unavailable', async () => {
    const { agent, id } = await signIn('user');
    const first = await Product.create({ ...product, user: id, inventory: 1 });
    const last = await Product.create({ ...product, user: id, inventory: 0 });
    await agent
      .post(orders)
      .send({
        items: [
          { product: first.id, amount: 1 },
          { product: last.id, amount: 1 },
        ],
      })
      .expect(HTTP.CONFLICT);
    expect((await Product.findById(first.id).orFail()).inventory).toBe(1);
    expect(payment).not.toHaveBeenCalled();
    expect(await Order.countDocuments()).toBe(0);
  });

  it('sells the last unit to only one concurrent buyer', async () => {
    const first = await signIn('user');
    const second = await signIn('user', 'other@example.com');
    const item = await Product.create({ ...product, user: first.id, inventory: 1 });
    const results = await Promise.all(
      [first, second].map(({ agent }) =>
        agent.post(orders).send({ items: [{ product: item.id, amount: 1 }] })
      )
    );
    expect(results.map(r => r.status).sort()).toEqual([HTTP.CREATED, HTTP.CONFLICT]);
    expect(await Order.countDocuments()).toBe(1);
    expect((await Product.findById(item.id).orFail()).inventory).toBe(0);
    expect(payment).toHaveBeenCalledTimes(1);
  });

  it('does not charge or save invalid carts or missing products', async () => {
    const { agent } = await signIn('user');
    const cart = { tax: 0, shippingFee: 0 };
    for (const items of [
      [],
      [{ product: missing, amount: 0 }],
      [{ product: missing, amount: '1' }],
    ]) {
      await agent
        .post(orders)
        .send({ ...cart, items })
        .expect(HTTP.BAD_REQUEST);
    }
    await agent
      .post(orders)
      .send({ ...cart, items: [{ product: missing, amount: 1 }] })
      .expect(HTTP.NOT_FOUND);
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
    await request(app)
      .post(auth + '/' + path)
      .send(body)
      .expect(HTTP.BAD_REQUEST);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('allows only one of two simultaneous reset attempts to succeed', async () => {
    const { email } = await signIn('user');
    await request(app)
      .post(auth + '/forgot-password')
      .send({ email })
      .expect(HTTP.OK);
    const token = tokenFromEmail(email);
    const passwords = ['first-password', 'second-password'];
    const responses = await Promise.all(
      passwords.map(password =>
        request(app)
          .post(auth + '/reset-password')
          .send({ email, token, password })
      )
    );
    expect(responses.map(r => r.status).sort()).toEqual([HTTP.OK, HTTP.BAD_REQUEST]);
    const winner = responses.findIndex(r => r.status === HTTP.OK);
    await request(app)
      .post(auth + '/login')
      .send({ email, password: passwords[winner] })
      .expect(HTTP.OK);
  });

  it('handles a stale session when the profile has been deleted', async () => {
    const { agent, id, email } = await signIn('user');
    await User.deleteOne({ _id: id });
    // Профіль може зникнути і після проходження middleware.
    await expect(updateUser({ name: 'New', email }, id)).rejects.toThrow('User not found');
    await expect(
      updateUserPassword({ oldPassword: account.password, newPassword: 'new-password' }, id)
    ).rejects.toThrow('Invalid Credentials');
    await agent
      .patch(users + '/updateUser')
      .send({ name: 'New', email })
      .expect(HTTP.UNAUTHORIZED);
    await agent
      .patch(users + '/updateUserPassword')
      .send({ oldPassword: account.password, newPassword: 'new-password' })
      .expect(HTTP.UNAUTHORIZED);
  });
});

it('recovers from duplicate-key conflicts during signup and session creation', async () => {
  const { email, password } = account;
  const duplicate = Object.assign(new Error('Duplicate key'), { code: 11000 });
  // Імітуємо інший запит, який вставив запис між пошуком і записом.
  const insertUser = User.create.bind(User);
  const create = jest.spyOn(User, 'create').mockImplementationOnce(async () => {
    await insertUser({ ...storedAccount, verificationToken: 'a'.repeat(80) });
    throw duplicate;
  });
  try {
    await request(app)
      .post(auth + '/register')
      .send(account)
      .expect(HTTP.OK);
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
  const lookup = jest
    .spyOn(Token, 'findOne')
    .mockImplementationOnce(() => Token.findOne({ _id: null }));
  try {
    await Token.create({
      _id: user._id,
      user: user._id,
      refreshToken: 'existing',
      ip: '127.0.0.1',
      userAgent: 'test',
    });
    await request(app)
      .post(auth + '/login')
      .send({ email, password })
      .expect(HTTP.OK);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(await Token.countDocuments()).toBe(1);
  } finally {
    upsert.mockRestore();
    lookup.mockRestore();
  }
});

it('logs requests in development mode', async () => {
  const mode = jest.replaceProperty(env, 'NODE_ENV', 'development');
  const output = jest.spyOn(process.stdout, 'write').mockReturnValue(true);
  try {
    await request(createApp())
      .get(root + '/unknown')
      .expect(HTTP.NOT_FOUND);
    expect(output).toHaveBeenCalledWith(expect.stringContaining('GET /api/v1/unknown 404'));
  } finally {
    output.mockRestore();
    mode.restore();
  }
});

it('passes async pagination errors to the Express error handler', async () => {
  await request(app)
    .get(products + '?page=0')
    .expect(HTTP.BAD_REQUEST, { msg: 'Invalid pagination parameters' });
});

it('rejects prohibited query keys without rewriting req.query', async () => {
  await request(app)
    .get(products + '?nested.field=test')
    .expect(HTTP.BAD_REQUEST, { msg: 'Invalid request field' });
});

it('checks nested field names after parsing JSON', async () => {
  const body = { ...account, profile: { 'nested.field': 'test' } };
  await request(app)
    .post(auth + '/register')
    .send(body)
    .expect(HTTP.BAD_REQUEST, { msg: 'Invalid request field' });
  expect(deliver).not.toHaveBeenCalled();
});

it('returns a safe response for malformed JSON', async () => {
  await request(app)
    .post(auth + '/login')
    .type('json')
    .send('{"password":"private"')
    .expect(HTTP.BAD_REQUEST, { msg: 'Invalid request' });
});

it('maps stored users to plain public data and rejects raw passwords at the model boundary', async () => {
  await expect(User.create(account)).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
  const { id } = await signIn('user');
  const profile = await repositories.users.findById(id);
  expect(profile).toStrictEqual({
    id,
    email: 'user@example.com',
    name: account.name,
    role: 'user',
    isVerified: true,
    verified: undefined,
  });
  expect(profile).not.toBeInstanceOf(mongoose.Document);
});

it('rolls back the stored review when the product rating write fails', async () => {
  const { id } = await signIn('user');
  const item = await Product.create({ ...product, user: id });
  const failure = new Error('rating write failed');
  const update = jest.spyOn(Product, 'updateOne').mockImplementationOnce(() => {
    throw failure;
  });
  try {
    await expect(
      reviewService.createReview({ product: item.id, rating: 4, title: 'Desk', comment: 'Oak' }, id)
    ).rejects.toBe(failure);
    expect(await Review.countDocuments({ product: item._id })).toBe(0);
    expect((await Product.findById(item.id).orFail()).numOfReviews).toBe(0);
  } finally {
    update.mockRestore();
  }
});

describe('business invariants', () => {
  it('records only one payment under concurrent requests and permits the same retry', async () => {
    const { agent, id } = await signIn('user');
    const item = await Product.create({ ...product, user: id });
    const created = await agent
      .post(orders)
      .send({ items: [{ product: item.id, amount: 1 }] })
      .expect(HTTP.CREATED);
    const url = orders + '/' + created.body.order._id;
    const pay = (paymentIntentId: string) => agent.patch(url).send({ paymentIntentId });
    const attempts = await Promise.all([pay('pi_a'), pay('pi_b')]);
    expect(attempts.map(r => r.status).sort()).toEqual([HTTP.OK, HTTP.CONFLICT]);
    const winner = attempts.find(r => r.status === HTTP.OK)!.body.order.paymentIntentId;
    await pay(winner).expect(HTTP.OK);
    expect((await agent.get(url)).body.order.paymentIntentId).toBe(winner);
    await Order.updateOne({ _id: created.body.order._id }, { status: 'canceled' });
    await pay(winner).expect(HTTP.CONFLICT);
  });

  it('cancels a pending email change when the user explicitly saves the current address', async () => {
    const { agent, email } = await signIn('user');
    const other = 'pending@example.com';
    const update = (address: string) =>
      agent.patch(users + '/updateUser').send({ name: 'Buyer', email: address });
    await update(other).expect(HTTP.OK);
    const verificationToken = tokenFromEmail(other);
    await update(email).expect(HTTP.OK);
    await request(app)
      .post(auth + '/verify-email')
      .send({ email: other, verificationToken })
      .expect(HTTP.UNAUTHORIZED);
  });

  it('discards pending address changes after password recovery', async () => {
    const { agent, email } = await signIn('user');
    const other = 'pending@example.com';
    await agent
      .patch(users + '/updateUser')
      .send({ name: 'Buyer', email: other })
      .expect(HTTP.OK);
    const verificationToken = tokenFromEmail(other);
    await request(app)
      .post(auth + '/forgot-password')
      .send({ email })
      .expect(HTTP.OK);
    await request(app)
      .post(auth + '/reset-password')
      .send({ email, token: tokenFromEmail(email), password: 'new-password' })
      .expect(HTTP.OK);
    await request(app)
      .post(auth + '/verify-email')
      .send({ email: other, verificationToken })
      .expect(HTTP.UNAUTHORIZED);
  });

  it('retires the previous mailbox reset link on email confirmation', async () => {
    const { agent, email } = await signIn('user');
    const other = 'next@example.com';
    await request(app)
      .post(auth + '/forgot-password')
      .send({ email })
      .expect(HTTP.OK);
    const token = tokenFromEmail(email);
    await agent
      .patch(users + '/updateUser')
      .send({ name: 'Buyer', email: other })
      .expect(HTTP.OK);
    await request(app)
      .post(auth + '/verify-email')
      .send({ email: other, verificationToken: tokenFromEmail(other) })
      .expect(HTTP.OK);
    await request(app)
      .post(auth + '/reset-password')
      .send({ email: other, token, password: 'new-password' })
      .expect(HTTP.BAD_REQUEST);
  });

  it('supports credentialed browser requests from the configured frontend', async () => {
    const origin = new URL(env.FRONTEND_ORIGIN).origin;
    await request(app)
      .options(auth + '/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .expect('Access-Control-Allow-Origin', origin)
      .expect('Access-Control-Allow-Credentials', 'true');
    const other = await request(app).get(products).set('Origin', 'https://unrelated.example.com');
    expect(other.headers['access-control-allow-origin']).not.toBe('https://unrelated.example.com');
  });
});

it('uses a payment reference for at most one order, including simultaneous payments', async () => {
  const { agent, id } = await signIn('user');
  const item = await Product.create({ ...product, user: id });
  const create = async () =>
    (
      await agent
        .post(orders)
        .send({ items: [{ product: item.id, amount: 1 }] })
        .expect(HTTP.CREATED)
    ).body.order._id;
  const ids = [await create(), await create()];
  const attempts = await Promise.all(
    ids.map(key => agent.patch(orders + '/' + key).send({ paymentIntentId: 'pi_shared' }))
  );
  expect(attempts.map(r => r.status).sort()).toEqual([HTTP.OK, HTTP.CONFLICT]);
  expect(await Order.countDocuments({ status: 'pending' })).toBe(1);
});
