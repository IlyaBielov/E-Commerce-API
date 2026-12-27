import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import type {
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
  VerifyEmailBody,
} from './auth.dto';
import { attachCookiesToResponse, clearSessionCookies } from '../../shared/utils';

import { authService } from '../../services';

export const register = async (
  req: Request<Record<string, never>, unknown, RegisterBody>,
  res: Response
) => {
  const created = await authService.register(req.body);
  res.status(created ? StatusCodes.CREATED : StatusCodes.OK).json({
    msg: created
      ? 'Account created. Check your email to verify your account.'
      : 'Verification email sent again. Check your inbox.',
  });
};

export const login = async (
  req: Request<Record<string, never>, unknown, LoginBody>,
  res: Response
) => {
  const { user, refreshToken } = await authService.login(req.body, {
    ip: req.ip,
    userAgent: req.get('User-Agent') || 'unknown',
  });
  attachCookiesToResponse({ res, user, refreshToken });

  res.status(StatusCodes.OK).json({ user });
};

export const logout = async (req: Request, res: Response) => {
  await authService.logout(req.signedCookies?.refreshToken, req.signedCookies?.accessToken);
  clearSessionCookies(res);
  res.status(StatusCodes.OK).json({ msg: 'user logged out!' });
};

export const verifyEmail = async (
  req: Request<Record<string, never>, unknown, VerifyEmailBody>,
  res: Response
) => {
  await authService.verifyEmail(req.body);
  res.status(StatusCodes.OK).json({ msg: 'Email verified' });
};

export const forgotPassword = async (
  req: Request<Record<string, never>, unknown, ForgotPasswordBody>,
  res: Response
) => {
  await authService.forgotPassword(req.body);
  // Однакова відповідь для відомого й невідомого email.
  res.status(StatusCodes.OK).json({
    msg: 'If an account exists for this email, you will receive a password reset link.',
  });
};

export const resetPassword = async (
  req: Request<Record<string, never>, unknown, ResetPasswordBody>,
  res: Response
) => {
  await authService.resetPassword(req.body);
  clearSessionCookies(res);
  res.status(StatusCodes.OK).json({ msg: 'Password updated. You can now log in.' });
};
