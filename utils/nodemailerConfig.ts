import type { SMTPTransportOptions } from 'nodemailer';

export const nodemailerConfig = {
  host: 'smtp.ethereal.email',
  port: 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
} satisfies SMTPTransportOptions;
