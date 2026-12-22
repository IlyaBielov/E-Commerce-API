const sendEmail = require('./sendEmail');

const sendResetPasswordEmail = ({ email, token, origin }) => {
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

module.exports = sendResetPasswordEmail;
