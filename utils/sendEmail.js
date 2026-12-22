const nodemailer = require('nodemailer');
const config = require('./nodemailerConfig');

const transporter = nodemailer.createTransport(config);

const sendEmail = ({ to, subject, html }) =>
  transporter.sendMail({ from: config.auth.user, to, subject, html });

module.exports = sendEmail;
