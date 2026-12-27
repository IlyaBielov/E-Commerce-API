import { writeOptions } from '../../db/writeOptions';
import { randomBytes } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { mapOptional } from '../../db/mapper';
import { isDuplicateKey } from '../../db/errors';
import { Token } from './token.model';
import { toSession } from './token.mapper';
import type { TokenRepository } from './token.repository.interface';

export function mongooseTokens(session: ClientSession | null): TokenRepository {
  return {
    async findActive(user) {
      return mapOptional(await Token.findOne({ user, isValid: true }).session(session), toSession);
    },
    async findByUser(user) {
      return mapOptional(await Token.findOne({ user }).session(session), toSession);
    },
    async revoke(user, refreshToken) {
      await Token.deleteOne({ user, refreshToken }, writeOptions(session));
    },
    async revokeAll(user) {
      await Token.deleteMany({ user }, writeOptions(session));
    },
    async getOrCreate(user, context) {
      const existing = await Token.findOne({ user })
        .sort({ createdAt: -1, _id: -1 })
        .session(session);
      if (existing) return toSession(existing);
      try {
        const doc = await Token.findOneAndUpdate(
          { _id: user },
          { $setOnInsert: { refreshToken: randomBytes(40).toString('hex'), ...context, user } },
          {
            ...writeOptions(session),
            upsert: true,
            returnDocument: 'after',
            runValidators: true,
          }
        );
        return toSession(doc);
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
        const token = await Token.findById(user).session(session);
        if (!token) throw error;
        return toSession(token);
      }
    },
  };
}
