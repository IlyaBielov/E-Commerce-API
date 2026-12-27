import type { Account, Credentials, PasswordGuard, UserEntity } from './user.entity';

export interface UserRepository {
  findCustomers(): Promise<UserEntity[]>;
  findById(id: string): Promise<UserEntity | null>;
  findAccount(id: string): Promise<Account | null>;
  emailExists(email: string): Promise<boolean>;
  updateProfile(
    account: Account,
    changes: Pick<Account, 'name' | 'pendingEmail' | 'verificationToken'>
  ): Promise<UserEntity | null>;
  findForPasswordChange(id: string): Promise<Credentials | null>;
  replacePassword(id: string, hash: string, guard: PasswordGuard): Promise<boolean>;
  promoteVerified(email: string): Promise<string | null>;
}
