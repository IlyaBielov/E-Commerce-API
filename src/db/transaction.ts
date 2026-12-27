import mongoose, { type ClientSession } from 'mongoose';
import type { Repositories, UnitOfWork } from '../shared/unitOfWork';
import { mongooseUsers } from '../modules/users/user.repository';
import { mongooseReviews } from '../modules/reviews/review.repository';
import { mongooseProducts } from '../modules/products/product.repository';
import { mongooseOrders } from '../modules/orders/order.repository';
import { mongooseTokens } from '../shared/sessions/token.repository';

export function mongooseRepositories(session: ClientSession | null): Repositories {
  return {
    users: mongooseUsers(session),
    products: mongooseProducts(session),
    reviews: mongooseReviews(session),
    orders: mongooseOrders(session),
    tokens: mongooseTokens(session),
  };
}

export const mongoUnitOfWork: UnitOfWork = {
  execute: work => mongoose.connection.transaction(session => work(mongooseRepositories(session))),
};
