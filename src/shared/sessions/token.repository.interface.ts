import type { Session, LoginContext } from './token.entity';
export interface TokenRepository {
  findActive(user: string): Promise<Session | null>;
  findByUser(user: string): Promise<Session | null>;
  revoke(user: string, refreshToken: string): Promise<void>;
  revokeAll(user: string): Promise<void>;
  getOrCreate(user: string, context: LoginContext): Promise<Session>;
}
