import type { PasswordHasher } from './password';

export interface AccountDependencies {
  passwords: PasswordHasher;
  sendVerification(email: string, token: string): Promise<unknown>;
}
