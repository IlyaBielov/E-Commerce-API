import { env } from '../../config/env';
import type { SMTPTransportOptions } from 'nodemailer';

export const nodemailerConfig = {
  host: 'smtp.ethereal.email',
  port: 587,
  secure: false,
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
} satisfies SMTPTransportOptions;
