import { isDuplicateKey } from '../../db/errors';
import { ConflictError } from '../../shared/errors';
import { writeOptions } from '../../db/writeOptions';
import type { ClientSession } from 'mongoose';
import { mapOptional } from '../../db/mapper';
import { Order } from './order.model';
import { toOrder } from './order.mapper';
import type { OrderRepository } from './order.repository.interface';

export function mongooseOrders(session: ClientSession | null): OrderRepository {
  return {
    async findAll() {
      return (await Order.find({}).session(session)).map(toOrder);
    },
    async findById(id) {
      return mapOptional(await Order.findById(id).session(session), toOrder);
    },
    async findByUser(user) {
      return (await Order.find({ user }).session(session)).map(toOrder);
    },
    async create(data) {
      return toOrder(await new Order(data).save(writeOptions(session)));
    },
    async markPendingAsPaid(id, paymentIntentId) {
      // Два одночасні запити не можуть обидва змінити pending на paid.
      try {
        return mapOptional(
          await Order.findOneAndUpdate(
            { _id: id, status: 'pending' },
            { status: 'paid', paymentIntentId },
            { ...writeOptions(session), returnDocument: 'after', runValidators: true }
          ),
          toOrder
        );
      } catch (error) {
        if (isDuplicateKey(error))
          throw new ConflictError('Payment already assigned to another order');
        throw error;
      }
    },
  };
}
