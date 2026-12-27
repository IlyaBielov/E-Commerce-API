import { isDuplicateKey } from '../../db/errors';
import { mapOptional } from '../../db/mapper';
import { User } from '../users/user.model';
import { toCredentials, toAccount } from '../users/user.mapper';
import type { AuthRepository } from './auth.repository.interface';

const findWithPassword: AuthRepository['findWithPassword'] = async email => {
  const doc = await User.findOne({ email }).select('+password');
  return mapOptional(doc, toCredentials);
};

export const mongooseAuth: AuthRepository = {
  findWithPassword,
  async register({ name, email, passwordHash, verificationToken }) {
    try {
      const user = await User.create({ name, email, password: passwordHash, verificationToken });
      return { user: toCredentials(user), created: true };
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const user = await findWithPassword(email);
      if (!user) throw error;
      return { user, created: false };
    }
  },
  async restoreVerificationToken(user, token) {
    const filter = { _id: user.id, isVerified: { $ne: true } };
    const updated = await User.findOneAndUpdate(
      { ...filter, verificationToken: user.verificationToken ?? null },
      { $set: { verificationToken: token } },
      { returnDocument: 'after' }
    );
    return mapOptional(updated ?? (await User.findOne(filter)), toAccount);
  },
  async credentialsMatch(user) {
    return Boolean(
      await User.exists({
        _id: user.id,
        password: user.passwordHash,
        email: user.email,
        role: user.role,
        isVerified: true,
      })
    );
  },
  async confirmEmail({ email, verificationToken }) {
    const result = await User.updateOne(
      {
        verificationToken,
        $or: [
          { email, isVerified: { $ne: true } },
          { pendingEmail: email, isVerified: true },
        ],
      },
      {
        $set: { email, isVerified: true, verified: new Date() },
        $unset: {
          pendingEmail: 1,
          verificationToken: 1,
          passwordToken: 1,
          passwordTokenExpirationDate: 1,
        },
      }
    );
    return result.matchedCount === 1;
  },
  async storeResetToken(email, hash, expires) {
    const result = await User.updateOne(
      { email, isVerified: true },
      { passwordToken: hash, passwordTokenExpirationDate: expires }
    );
    return result.matchedCount === 1;
  },
  async findForPasswordReset(email, hash) {
    const user = await User.findOne({
      email,
      isVerified: true,
      passwordToken: hash,
      passwordTokenExpirationDate: { $gt: new Date() },
    });
    return user ? String(user._id) : null;
  },
};
