import { randomBytes, createHash } from 'node:crypto';
import * as CustomError from '../../shared/errors';
import type { Account, PasswordGuard } from '../users/user.entity';
import type { AuthRepository } from './auth.repository.interface';
import type { TokenRepository } from '../../shared/sessions/token.repository.interface';
import type { LoginContext } from '../../shared/sessions/token.entity';
import type { AccountDependencies } from '../../shared/accountDependencies';
import type { SessionTokenPayload } from '../../shared/validation/tokens';
import type {
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
  VerifyEmailBody,
} from './auth.dto';
import { createTokenUser } from '../../shared/utils/createTokenUser';

interface AuthDependencies extends AccountDependencies {
  replacePassword(id: string, password: string, guard: PasswordGuard): Promise<boolean>;
  sendReset(email: string, token: string): Promise<unknown>;
  readToken(value: unknown, type: 'access' | 'refresh'): SessionTokenPayload | null;
  sessionIdFor(key: string): string;
}

const verificationTokenPattern = /^[a-f0-9]{80}$/;

const hasVerificationToken = (token: string | null | undefined): token is string =>
  typeof token === 'string' && verificationTokenPattern.test(token);

export function createAuthService(
  authRepository: AuthRepository,
  tokenRepository: TokenRepository,
  {
    passwords,
    sendVerification,
    sendReset,
    replacePassword,
    readToken,
    sessionIdFor,
  }: AuthDependencies
) {
  const register = async ({ name, email, password }: RegisterBody) => {
    const existing = await authRepository.findWithPassword(email);
    const { user, created } = existing
      ? { user: existing, created: false }
      : await authRepository.register({
          name,
          email,
          passwordHash: await passwords.hash(password),
          verificationToken: randomBytes(40).toString('hex'),
        });
    let account: Account = user;
    // Повторюємо надсилання лише для непідтвердженого акаунта з правильним паролем.
    if (!created) {
      if (user.isVerified || !(await passwords.compare(password, user.passwordHash))) {
        throw new CustomError.BadRequestError('Email already exists');
      }

      if (!hasVerificationToken(user.verificationToken)) {
        const updated = await authRepository.restoreVerificationToken(
          user,
          randomBytes(40).toString('hex')
        );
        if (!updated) {
          throw new CustomError.BadRequestError('Email already exists');
        }
        account = updated;
      }
    }

    const { verificationToken } = account;
    if (!hasVerificationToken(verificationToken)) {
      throw new CustomError.BadRequestError('Email already exists');
    }

    await sendVerification(account.email, verificationToken);
    return created;
  };

  const login = async (body: LoginBody, context: LoginContext) => {
    const { email, password } = body;

    // Для порівняння через bcrypt потрібен збережений хеш пароля.
    const user = await authRepository.findWithPassword(email);

    // Однакова помилка для обох випадків приховує, чи існує акаунт.
    if (!user) {
      throw new CustomError.UnauthenticatedError('Invalid Credentials');
    }

    const isPasswordCorrect = await passwords.compare(password, user.passwordHash);

    if (!isPasswordCorrect) {
      throw new CustomError.UnauthenticatedError('Invalid Credentials');
    }

    if (!user.isVerified) {
      throw new CustomError.UnauthenticatedError('Please verify your email');
    }

    const token = await tokenRepository.getOrCreate(user.id, context);
    // Поки bcrypt перевіряв пароль, інший запит міг змінити облікові дані.
    if (!token?.isValid || !(await authRepository.credentialsMatch(user))) {
      throw new CustomError.UnauthenticatedError('Invalid Credentials');
    }

    return { user: createTokenUser(user), refreshToken: token.refreshToken };
  };

  const logout = async (refreshToken: unknown, accessToken: unknown) => {
    const payload = readToken(refreshToken, 'refresh') ?? readToken(accessToken, 'access');
    if (!payload) return;
    const user = payload.user.userId;
    if (payload.type === 'refresh') {
      await tokenRepository.revoke(user, payload.refreshToken);
      return;
    }

    // За однією access-cookie можна відкликати лише відповідну сесію.
    const session = await tokenRepository.findByUser(user);
    if (session && sessionIdFor(session.refreshToken) === payload.sessionId) {
      await tokenRepository.revoke(user, session.refreshToken);
    }
  };

  const verifyEmail = async (body: VerifyEmailBody) => {
    if (!(await authRepository.confirmEmail(body))) {
      throw new CustomError.UnauthenticatedError('Verification failed');
    }
  };

  const forgotPassword = async (body: ForgotPasswordBody) => {
    const { email } = body;

    const token = randomBytes(32).toString('hex');
    const hash = createHash('sha256').update(token).digest('hex');
    const expires = new Date(Date.now() + 10 * 60 * 1000);
    if (await authRepository.storeResetToken(email, hash, expires)) {
      try {
        await sendReset(email, token);
      } catch {
        // Не повідомляємо, чи існує акаунт, навіть якщо SMTP недоступний.
      }
    }
  };

  const resetPassword = async (body: ResetPasswordBody) => {
    const { email, token, password } = body;

    const hash = createHash('sha256').update(token).digest('hex');
    const id = await authRepository.findForPasswordReset(email, hash);
    if (!id || !(await replacePassword(id, password, { email, resetHash: hash }))) {
      throw new CustomError.BadRequestError('Invalid or expired password reset link.');
    }
  };
  return { register, login, logout, verifyEmail, forgotPassword, resetPassword };
}
