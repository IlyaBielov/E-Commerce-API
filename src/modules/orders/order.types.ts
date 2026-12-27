import type { orderResponse } from '../../shared/presentation';
import type { OrderEntity } from './order.entity';
import type { AuthenticatedLocals } from '../../shared/types/auth';

export type CreateOrderParams = Record<string, never>;

export type CreateOrderResponse = {
  order: ReturnType<typeof orderResponse>;
  clientSecret: string;
};

export type OrderLocals = AuthenticatedLocals & {
  order: OrderEntity;
};
