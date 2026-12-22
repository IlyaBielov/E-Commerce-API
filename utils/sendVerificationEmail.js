const { StatusCodes } = require('http-status-codes');
const { CustomAPIError } = require('../errors');
const sendEmail = require('./sendEmail');

const sendVerificationEmail = async ({ email, verificationToken, origin }) => {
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
    error.statusCode = StatusCodes.SERVICE_UNAVAILABLE;
    error.cause = cause;
    throw error;
  }
};

module.exports = sendVerificationEmail;
