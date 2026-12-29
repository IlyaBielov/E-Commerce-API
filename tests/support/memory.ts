import type { Repositories, UnitOfWork } from '../../src/shared/unitOfWork';
import type { AuthRepository } from '../../src/modules/auth/auth.repository.interface';
import type { Credentials, UserEntity } from '../../src/modules/users/user.entity';
import type { ProductEntity } from '../../src/modules/products/product.entity';
import type { ReviewEntity } from '../../src/modules/reviews/review.entity';
import type { OrderEntity } from '../../src/modules/orders/order.entity';
import type { Session } from '../../src/shared/sessions/token.entity';
import { BadRequestError, ConflictError } from '../../src/shared/errors';

type Row = Credentials & { resetHash?: string; expires?: Date };

function profile({ id, name, email, role, isVerified, verified }: Row): UserEntity {
  return { id, name, email, role, isVerified, verified };
}

export function memoryStore() {
  const state = {
    users: new Map<string, Row>(),
    tokens: new Map<string, Session>(),
    products: new Map<string, ProductEntity>(),
    reviews: new Map<string, ReviewEntity>(),
    orders: new Map<string, OrderEntity>(),
  };
  let sequence = 0;
  const next = () => String(++sequence);
  const accounts = () => [...state.users.values()];
  const byEmail = (email: string) => accounts().find(u => u.email === email);
  const validReset = (row: Row, hash: string) =>
    row.isVerified && row.resetHash === hash && row.expires && row.expires > new Date();

  const auth: AuthRepository = {
    async findWithPassword(email) {
      return structuredClone(byEmail(email) ?? null);
    },
    async register(data) {
      const existing = byEmail(data.email);
      if (existing) return { created: false, user: structuredClone(existing) };
      const user: Row = { ...data, id: next(), isVerified: false, role: 'user' };
      state.users.set(user.id, user);
      return { created: true, user: structuredClone(user) };
    },
    async restoreVerificationToken(user, token) {
      const row = state.users.get(user.id);
      if (!row || row.isVerified) return null;
      if (row.verificationToken === user.verificationToken) row.verificationToken = token;
      return structuredClone(row);
    },
    async credentialsMatch(user) {
      const row = state.users.get(user.id);
      return (
        !!row?.isVerified &&
        row.email === user.email &&
        row.passwordHash === user.passwordHash &&
        row.role === user.role
      );
    },
    async confirmEmail({ email, verificationToken }) {
      const row = accounts().find(
        u =>
          u.verificationToken === verificationToken &&
          (u.isVerified ? u.pendingEmail : u.email) === email
      );
      if (!row) return false;
      Object.assign(row, { email, isVerified: true, verified: new Date() });
      delete row.pendingEmail;
      delete row.verificationToken;
      delete row.resetHash;
      delete row.expires;
      return true;
    },
    async storeResetToken(email, resetHash, expires) {
      const row = byEmail(email);
      if (!row?.isVerified) return false;
      Object.assign(row, { resetHash, expires });
      return true;
    },
    async findForPasswordReset(email, hash) {
      const row = byEmail(email);
      return row && validReset(row, hash) ? row.id : null;
    },
  };

  function repositories(db: typeof state): Repositories {
    const users = () => [...db.users.values()];
    const reviews = (id: string) => [...db.reviews.values()].filter(r => r.product === id);
    return {
      users: {
        async findCustomers() {
          return users()
            .filter(u => u.role === 'user')
            .map(profile);
        },
        async findById(id) {
          const row = db.users.get(id);
          return row ? profile(row) : null;
        },
        async findAccount(id) {
          const row = db.users.get(id);
          return row
            ? {
                ...profile(row),
                pendingEmail: row.pendingEmail,
                verificationToken: row.verificationToken,
              }
            : null;
        },
        async emailExists(email) {
          return users().some(u => u.email === email);
        },
        async updateProfile(account, changes) {
          const row = db.users.get(account.id);
          if (
            !row ||
            row.email !== account.email ||
            row.pendingEmail !== account.pendingEmail ||
            row.verificationToken !== account.verificationToken
          )
            return null;
          if (!changes.pendingEmail) {
            delete row.pendingEmail;
            delete row.verificationToken;
          }
          return profile(Object.assign(row, changes));
        },
        async findForPasswordChange(id) {
          return structuredClone(db.users.get(id) ?? null);
        },
        async replacePassword(id, hash, guard) {
          const row = db.users.get(id);
          if (!row) return false;
          if (
            'previousHash' in guard
              ? row.passwordHash !== guard.previousHash
              : row.email !== guard.email || !validReset(row, guard.resetHash)
          )
            return false;
          row.passwordHash = hash;
          delete row.pendingEmail;
          delete row.verificationToken;
          delete row.resetHash;
          delete row.expires;
          return true;
        },
        async promoteVerified(email) {
          const row = users().find(u => u.email === email && u.isVerified);
          if (!row) return null;
          row.role = 'admin';
          return row.id;
        },
      },
      tokens: {
        async findActive(id) {
          const token = db.tokens.get(id);
          return token?.isValid ? structuredClone(token) : null;
        },
        async findByUser(id) {
          return structuredClone(db.tokens.get(id) ?? null);
        },
        async revoke(id, key) {
          if (db.tokens.get(id)?.refreshToken === key) db.tokens.delete(id);
        },
        async revokeAll(id) {
          db.tokens.delete(id);
        },
        async getOrCreate(id) {
          const token = db.tokens.get(id) ?? { refreshToken: next(), isValid: true };
          db.tokens.set(id, token);
          return structuredClone(token);
        },
      },
      products: {
        async findAll(skip = 0, limit = 0) {
          const items = [...db.products.values()].sort((a, b) => a.id.localeCompare(b.id));

          return structuredClone(items.slice(skip, limit ? skip + limit : undefined));
        },
        async countAll() {
          return db.products.size;
        },
        async findById(id) {
          return structuredClone(db.products.get(id) ?? null);
        },
        async findByIds(ids) {
          return structuredClone([...db.products.values()].filter(p => ids.includes(p.id)));
        },
        async create(data) {
          const id = next();
          const product = {
            id,
            image: '/uploads/example.jpeg',
            colors: ['#222'],
            inventory: 15,
            featured: false,
            freeShipping: false,
            averageRating: 0,
            numOfReviews: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
          };
          db.products.set(id, product);
          return structuredClone(product);
        },
        async update(id, data) {
          const row = db.products.get(id);
          return row ? structuredClone(Object.assign(row, data)) : null;
        },
        async remove(id) {
          db.products.delete(id);
        },
        async decrementStock(lines) {
          let count = 0;
          for (const { product, amount } of lines) {
            const row = db.products.get(product.id)!;
            if (row.inventory >= amount) {
              row.inventory -= amount;
              count++;
            }
          }
          return count;
        },
        async updateRating(id, summary) {
          Object.assign(db.products.get(id)!, summary);
        },
      },
      reviews: {
        async create(data) {
          if (reviews(data.product).some(r => r.user === data.user))
            throw new BadRequestError('Duplicate review');
          const row = { ...data, id: next(), createdAt: new Date(), updatedAt: new Date() };
          db.reviews.set(row.id, row);
          return structuredClone(row);
        },
        async findById(id) {
          return structuredClone(db.reviews.get(id) ?? null);
        },
        async findByProduct(id) {
          return structuredClone(reviews(id));
        },
        async findAllWithProducts() {
          return [...db.reviews.values()].map(r => {
            const p = db.products.get(r.product);
            return {
              ...r,
              product: p ? { id: p.id, name: p.name, company: p.company, price: p.price } : null,
            };
          });
        },
        async update(id, changes) {
          return structuredClone(Object.assign(db.reviews.get(id)!, changes));
        },
        async remove(id) {
          db.reviews.delete(id);
        },
        async removeByProduct(id) {
          for (const row of reviews(id)) db.reviews.delete(row.id);
        },
        async summarize(id) {
          const rows = reviews(id);
          return {
            numOfReviews: rows.length,
            averageRating: rows.length
              ? rows.reduce((sum, r) => sum + r.rating, 0) / rows.length
              : 0,
          };
        },
      },
      orders: {
        async findAll() {
          return structuredClone([...db.orders.values()]);
        },
        async findById(id) {
          return structuredClone(db.orders.get(id) ?? null);
        },
        async findByUser(user) {
          return structuredClone([...db.orders.values()].filter(o => o.user === user));
        },
        async create(data) {
          const row: OrderEntity = {
            ...data,
            id: next(),
            orderItems: data.orderItems.map(i => ({ ...i, id: next() })),
            status: 'pending',
            createdAt: new Date(),
            updatedAt: new Date(),
            version: 0,
          };
          db.orders.set(row.id, row);
          return structuredClone(row);
        },
        async markPendingAsPaid(id, paymentIntentId) {
          const row = db.orders.get(id);
          if (row?.status !== 'pending') return null;
          if ([...db.orders.values()].some(o => o.paymentIntentId === paymentIntentId))
            throw new ConflictError('Payment already assigned to another order');
          return structuredClone(Object.assign(row, { paymentIntentId, status: 'paid' as const }));
        },
      },
    };
  }

  // Для послідовних тестів фіксуємо копію стану лише після успішного завершення.
  const unit: UnitOfWork = {
    async execute(work) {
      const draft = structuredClone(state);
      const result = await work(repositories(draft));
      Object.assign(state, draft);
      return result;
    },
  };
  return { state, auth, unit, repositories: repositories(state) };
}
