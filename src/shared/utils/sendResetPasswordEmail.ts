import type { SMTPSentMessageInfo } from 'nodemailer';
import { sendEmail } from './sendEmail';

export const sendResetPasswordEmail = ({
  email,
  token,
  origin,
}: {
  email: string;
  token: string;
  origin: string | undefined;
}): Promise<SMTPSentMessageInfo> => {
  const link = new URL('/user/reset-password', origin);
  link.searchParams.set('token', token);
  link.searchParams.set('email', email);

  const href = link.href.replaceAll('&', '&amp;');

  return sendEmail({
    to: email,
    subject: 'Reset your password',
    html: `<p><a href="${href}">Reset your password</a>. This link expires in 10 minutes.</p>`,
  });
};
