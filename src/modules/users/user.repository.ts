import { writeOptions } from '../../db/writeOptions';
import type { ClientSession } from 'mongoose';
import { mapOptional } from '../../db/mapper';
import { USER_ROLES } from '../../shared/types/roles';
import { User } from './user.model';
import { toUser, toAccount, toCredentials } from './user.mapper';
import type { UserRepository } from './user.repository.interface';

export function mongooseUsers(session: ClientSession | null): UserRepository {
  return {
    async findCustomers() {
      return (await User.find({ role: USER_ROLES.User }).session(session)).map(toUser);
    },
    async findById(id) {
      return mapOptional(await User.findById(id).session(session), toUser);
    },
    async findAccount(id) {
      return mapOptional(await User.findById(id).session(session), toAccount);
    },
    async emailExists(email) {
      return Boolean(await User.exists({ email }).session(session));
    },
    async updateProfile(account, changes) {
      // Старий запит не має відновити посилання, яке вже скасовано або використано.
      const filter = {
        _id: account.id,
        email: account.email,
        pendingEmail: account.pendingEmail ?? null,
        verificationToken: account.verificationToken ?? null,
      };
      const update = changes.pendingEmail
        ? { $set: changes }
        : { $set: { name: changes.name }, $unset: { pendingEmail: 1, verificationToken: 1 } };
      const updated = await User.findOneAndUpdate(filter, update, {
        ...writeOptions(session),
        returnDocument: 'after',
        runValidators: true,
      });
      return mapOptional(updated, toUser);
    },
    async findForPasswordChange(id) {
      return mapOptional(
        await User.findById(id).select('+password').session(session),
        toCredentials
      );
    },
    async replacePassword(id, hash, guard) {
      // Повторно перевіряємо попередній хеш або одноразовий токен під час запису.
      const filter =
        'previousHash' in guard
          ? { password: guard.previousHash }
          : {
              email: guard.email,
              isVerified: true,
              passwordToken: guard.resetHash,
              passwordTokenExpirationDate: { $gt: new Date() },
            };
      const result = await User.updateOne(
        { _id: id, ...filter },
        {
          $set: { password: hash },
          $unset: {
            passwordToken: 1,
            passwordTokenExpirationDate: 1,
            pendingEmail: 1,
            verificationToken: 1,
          },
        },
        { ...writeOptions(session), runValidators: true }
      );
      return result.matchedCount === 1;
    },
    async promoteVerified(email) {
      const user = await User.findOneAndUpdate(
        { email, isVerified: true },
        { role: USER_ROLES.Admin },
        { ...writeOptions(session), runValidators: true }
      );
      return user ? String(user._id) : null;
    },
  };
}
