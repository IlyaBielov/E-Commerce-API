import type { Token } from './token.model';
import type { Session } from './token.entity';

export function toSession({ refreshToken, isValid }: InstanceType<typeof Token>): Session {
  return { refreshToken, isValid };
}
