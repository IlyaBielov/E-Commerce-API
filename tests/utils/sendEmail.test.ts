import { expect, it, jest } from '@jest/globals';

it('passes the configured sender and message to the SMTP transport', async () => {
  const sendMail = jest.fn<(mail: object) => Promise<{ messageId: string }>>().mockResolvedValueOnce({ messageId: 'test' });
  const createTransport = jest.fn((_options: object) => ({ sendMail }));
  jest.doMock('nodemailer', () => ({ createTransport }));
  const env = jest.replaceProperty(process, 'env', {
    ...process.env, SMTP_USER: 'sender@example.com', SMTP_PASS: 'test-only',
  });

  try {
    const { sendEmail } = await import('../../utils/sendEmail');
    const message = { to: 'user@example.com', subject: 'Hello', html: '<p>Hello</p>' };
    await expect(sendEmail(message)).resolves.toEqual({ messageId: 'test' });
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      auth: { user: 'sender@example.com', pass: 'test-only' },
    }));
    expect(sendMail).toHaveBeenCalledWith({ ...message, from: 'sender@example.com' });
  } finally {
    env.restore();
  }
});
