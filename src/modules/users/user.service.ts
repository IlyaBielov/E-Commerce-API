import type { UpdateUserBody, UpdateUserPasswordBody } from './user.dto';
import type { PasswordGuard } from './user.entity';
import type { UserRepository } from './user.repository.interface';
import type { UnitOfWork } from '../../shared/unitOfWork';
import type { AccountDependencies } from '../../shared/accountDependencies';
import * as CustomError from '../../shared/errors';
import { randomBytes } from 'node:crypto';
import { checkPermissions } from '../../shared/utils/checkPermissions';
import { createTokenUser } from '../../shared/utils/createTokenUser';
import type { TokenUser } from '../../shared/types/auth';

export function createUserService(
  userRepository: UserRepository,
  unit: UnitOfWork,
  { passwords, sendVerification }: AccountDependencies
) {
  const getAllUsers = async () => {
    // Фільтр виключає адмінів зі списку, але не перевіряє права запитувача.
    return userRepository.findCustomers();
  };

  const getSingleUser = async (userId: string, requestUser: TokenUser) => {
    const user = await userRepository.findById(userId);

    if (!user) {
      throw new CustomError.NotFoundError(`No user with id : ${userId}`);
    }

    checkPermissions(requestUser, user.id);
    return user;
  };

  const updateUser = async (body: UpdateUserBody, userId: string) => {
    const { email, name } = body;

    const user = await userRepository.findAccount(userId);

    if (!user) {
      throw new CustomError.NotFoundError('User not found');
    }

    // Поточний email діє, доки користувач не підтвердить новий.
    let verificationToken: string | undefined;
    if (email !== user.email) {
      if (await userRepository.emailExists(email)) {
        throw new CustomError.BadRequestError('Email already exists');
      }
      verificationToken =
        user.pendingEmail === email && user.verificationToken
          ? user.verificationToken
          : randomBytes(40).toString('hex');
    }
    const changes = verificationToken ? { name, pendingEmail: email, verificationToken } : { name };
    const updated = await userRepository.updateProfile(user, changes);
    if (!updated) throw new CustomError.ConflictError('Profile changed. Reload and try again.');
    if (verificationToken) await sendVerification(email, verificationToken);
    return { user: createTokenUser(updated), verificationSent: Boolean(verificationToken) };
  };

  const updateUserPassword = async (body: UpdateUserPasswordBody, userId: string) => {
    const { oldPassword, newPassword } = body;

    const user = await userRepository.findForPasswordChange(userId);

    if (!user) {
      throw new CustomError.UnauthenticatedError('Invalid Credentials');
    }

    const isPasswordCorrect = await passwords.compare(oldPassword, user.passwordHash);

    if (!isPasswordCorrect) {
      throw new CustomError.UnauthenticatedError('Invalid Credentials');
    }

    const changed = await replacePassword(userId, newPassword, { previousHash: user.passwordHash });
    if (!changed) throw new CustomError.UnauthenticatedError('Invalid Credentials');
  };

  async function replacePassword(id: string, password: string, guard: PasswordGuard) {
    const hash = await passwords.hash(password);
    return unit.execute(async ({ users, tokens }) => {
      if (!(await users.replacePassword(id, hash, guard))) return false;
      await tokens.revokeAll(id);
      return true;
    });
  }

  async function promoteAdmin(email: string) {
    await unit.execute(async ({ users, tokens }) => {
      const id = await users.promoteVerified(email);
      if (!id) throw new CustomError.NotFoundError('Verified account not found');
      await tokens.revokeAll(id);
    });
  }
  return {
    getAllUsers,
    getSingleUser,
    updateUser,
    updateUserPassword,
    replacePassword,
    promoteAdmin,
  };
}
