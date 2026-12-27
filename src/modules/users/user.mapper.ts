import type { User } from './user.model';
import type { UserEntity, Account, Credentials } from './user.entity';

type Document = InstanceType<typeof User>;

export function toUser(doc: Document): UserEntity {
  const { name, email, role, isVerified, verified } = doc;
  return { id: String(doc._id), name, email, role, isVerified, verified };
}
export function toAccount(doc: Document): Account {
  return {
    ...toUser(doc),
    pendingEmail: doc.pendingEmail,
    verificationToken: doc.verificationToken,
  };
}
export function toCredentials(doc: Document): Credentials {
  return { ...toAccount(doc), passwordHash: doc.password };
}
