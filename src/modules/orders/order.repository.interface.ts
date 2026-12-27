import type { NewOrder, OrderEntity } from './order.entity';

export interface OrderRepository {
  findById(id: string): Promise<OrderEntity | null>;
  findByUser(user: string): Promise<OrderEntity[]>;
  findAll(): Promise<OrderEntity[]>;
  create(data: NewOrder): Promise<OrderEntity>;
  markPendingAsPaid(id: string, paymentIntentId: string): Promise<OrderEntity | null>;
}
