import { writeOptions } from '../../db/writeOptions';
import type { ClientSession } from 'mongoose';
import { mapOptional } from '../../db/mapper';
import { Product } from './product.model';
import { toProduct } from './product.mapper';
import type { ProductRepository } from './product.repository.interface';

export function mongooseProducts(session: ClientSession | null): ProductRepository {
  return {
    async findAll() {
      return (await Product.find({}).session(session)).map(toProduct);
    },
    async findById(id) {
      return mapOptional(await Product.findById(id).session(session), toProduct);
    },
    async create(data) {
      return toProduct(await new Product(data).save(writeOptions(session)));
    },
    async update(id, data) {
      const doc = await Product.findByIdAndUpdate(id, data, {
        ...writeOptions(session),
        returnDocument: 'after',
        runValidators: true,
      });
      return mapOptional(doc, toProduct);
    },
    async remove(id) {
      await Product.deleteOne({ _id: id }, writeOptions(session));
    },
    async findByIds(ids) {
      return (await Product.find({ _id: { $in: ids } }).session(session)).map(toProduct);
    },
    async decrementStock(lines) {
      const result = await Product.bulkWrite(
        lines.map(({ product, amount }) => ({
          updateOne: {
            filter: { _id: product.id, inventory: { $gte: amount } },
            update: { $inc: { inventory: -amount } },
          },
        })),
        writeOptions(session)
      );
      return result.matchedCount;
    },
    async updateRating(id, summary) {
      await Product.updateOne({ _id: id }, summary, writeOptions(session));
    },
  };
}
