import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { sendEmail } from '../../src/shared/utils/sendEmail';

const sendEmailMock = jest.fn<typeof sendEmail>();
jest.doMock('../../src/shared/utils/sendEmail', () => ({ sendEmail: sendEmailMock }));

const input = {
  email: 'ilya+test@example.com',
  token: 'abc123',
  origin: 'https://shop.example.com',
};

describe('sendResetPasswordEmail', () => {
  beforeEach(() => {
    sendEmailMock.mockReset();
  });

  it('sends one reset link with the encoded email and expiry notice', async () => {
    // Завантажуємо модуль після підміни поштового сервісу.
    const { sendResetPasswordEmail } =
      await import('../../src/shared/utils/sendResetPasswordEmail');

    await sendResetPasswordEmail(input);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock).toHaveBeenCalledWith({
      to: input.email,
      subject: 'Reset your password',
      html: expect.stringContaining(
        'href="https://shop.example.com/user/reset-password?token=abc123&amp;email=ilya%2Btest%40example.com"'
      ),
    });
    expect(sendEmailMock.mock.calls[0][0].html).toContain('10 minutes');
  });

  it('passes the original delivery error to the caller', async () => {
    const { sendResetPasswordEmail } =
      await import('../../src/shared/utils/sendResetPasswordEmail');
    const cause = new Error('SMTP unavailable');
    sendEmailMock.mockRejectedValueOnce(cause);

    await expect(sendResetPasswordEmail(input)).rejects.toBe(cause);
  });
});
