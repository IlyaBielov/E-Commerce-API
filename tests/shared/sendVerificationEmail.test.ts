import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { sendEmail } from '../../src/shared/utils/sendEmail';
import { StatusCodes } from 'http-status-codes';

// Підміняємо тільки доставку. Посилання будує справжня функція.
const sendEmailMock = jest.fn<typeof sendEmail>();
jest.doMock('../../src/shared/utils/sendEmail', () => ({ sendEmail: sendEmailMock }));

const { sendVerificationEmail } = jest.requireActual<
  typeof import('../../src/shared/utils/sendVerificationEmail')
>('../../src/shared/utils/sendVerificationEmail');

const input = {
  email: 'ilya+test@example.com',
  verificationToken: 'abc123',
  origin: 'https://shop.example.com',
};

describe('sendVerificationEmail', () => {
  beforeEach(() => {
    sendEmailMock.mockReset();
  });

  it('sends one verification link with an encoded email address', async () => {
    await sendVerificationEmail(input);

    // Mock — перевіряємо кількість викликів і вміст листа.
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock).toHaveBeenCalledWith({
      to: input.email,
      subject: 'Verify your email',
      html: expect.stringContaining(
        'https://shop.example.com/user/verify-email?token=abc123&amp;email=ilya%2Btest%40example.com'
      ),
    });
  });

  it('reports a delivery failure as a 503 error', async () => {
    const cause = new Error('SMTP unavailable');
    // Stub — задаємо помилку, яку поверне поштовий сервіс.
    sendEmailMock.mockRejectedValueOnce(cause);

    await expect(sendVerificationEmail(input)).rejects.toMatchObject({
      statusCode: StatusCodes.SERVICE_UNAVAILABLE,
      cause,
    });
  });
});
