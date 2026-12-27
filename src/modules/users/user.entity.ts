import type { UserRole } from '../../shared/types/roles';

export interface UserEntity {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified: boolean;
  verified?: Date | null;
}

// Службові дані не входять до публічного профілю.
export interface Account extends UserEntity {
  pendingEmail?: string | null;
  verificationToken?: string | null;
}

export interface Credentials extends Account {
  passwordHash: string;
}

export type PasswordGuard = { previousHash: string } | { email: string; resetHash: string };
