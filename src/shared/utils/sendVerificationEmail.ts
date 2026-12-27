import { StatusCodes } from 'http-status-codes';
import type { SMTPSentMessageInfo } from 'nodemailer';
import { CustomAPIError } from '../errors';
import { sendEmail } from './sendEmail';

export const sendVerificationEmail = async ({
  email,
  verificationToken,
  origin,
}: {
  email: string;
  verificationToken: string;
  origin: string | undefined;
}): Promise<SMTPSentMessageInfo> => {
  try {
    const link = new URL('/user/verify-email', origin);
    link.searchParams.set('token', verificationToken);
    link.searchParams.set('email', email);

    const href = link.href.replaceAll('&', '&amp;');

    return await sendEmail({
      to: email,
      subject: 'Verify your email',
      html: `<p><a href="${href}">Verify your email</a></p>`,
    });
  } catch (cause) {
    const error = new CustomAPIError('Could not send verification email. Please try again.');
    throw Object.assign(error, { statusCode: StatusCodes.SERVICE_UNAVAILABLE, cause });
  }
};
