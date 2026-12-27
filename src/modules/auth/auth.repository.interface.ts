import type { Account, Credentials } from '../users/user.entity';
import type { VerifyEmailBody } from './auth.dto';

export interface AuthRepository {
  findWithPassword(email: string): Promise<Credentials | null>;
  register(
    data: Pick<Credentials, 'name' | 'email' | 'passwordHash'> & { verificationToken: string }
  ): Promise<{ user: Credentials; created: boolean }>;
  restoreVerificationToken(user: Account, token: string): Promise<Account | null>;
  credentialsMatch(user: Credentials): Promise<boolean>;
  confirmEmail(body: VerifyEmailBody): Promise<boolean>;
  storeResetToken(email: string, hash: string, expires: Date): Promise<boolean>;
  findForPasswordReset(email: string, hash: string): Promise<string | null>;
}
