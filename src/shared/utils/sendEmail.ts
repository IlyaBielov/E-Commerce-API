import { createTransport, type SMTPSentMessageInfo } from 'nodemailer';
import { nodemailerConfig } from './nodemailerConfig';

const transporter = createTransport(nodemailerConfig);

export const sendEmail = ({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<SMTPSentMessageInfo> =>
  transporter.sendMail({ from: nodemailerConfig.auth.user, to, subject, html });
