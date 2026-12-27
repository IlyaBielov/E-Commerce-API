import type { UserRepository } from '../modules/users/user.repository.interface';
import type { ProductRepository } from '../modules/products/product.repository.interface';
import type { ReviewRepository } from '../modules/reviews/review.repository.interface';
import type { OrderRepository } from '../modules/orders/order.repository.interface';
import type { TokenRepository } from './sessions/token.repository.interface';

export interface Repositories {
  products: ProductRepository;
  reviews: ReviewRepository;
  orders: OrderRepository;
  users: UserRepository;
  tokens: TokenRepository;
}

// Усередині execute використовуємо лише репозиторії поточної транзакції.
export interface UnitOfWork {
  execute<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;
}
