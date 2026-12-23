const User = require('../models/User');
const { USER_ROLES } = require('../enums/userRoles');
const { StatusCodes } = require('http-status-codes');
const CustomError = require('../errors');
const { randomBytes } = require('node:crypto');
const sendVerificationEmail = require('../utils/sendVerificationEmail');
const {
  createTokenUser,
  attachAccessCookieToResponse,
  checkPermissions,
} = require('../utils');

const getAllUsers = async (req, res) => {
  // Фільтр виключає адмінів зі списку, але не перевіряє права запитувача.
  const users = await User.find({ role: USER_ROLES.User });

  res.status(StatusCodes.OK).json({ users });
};

const getSingleUser = async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new CustomError.NotFoundError(
      `No user with id : ${req.params.id}`
    );
  }

  checkPermissions(res.locals.user, user._id);

  res.status(StatusCodes.OK).json({ user });
};

const showCurrentUser = (_req, res) => {
  res.status(StatusCodes.OK).json({ user: res.locals.user });
};


const updateUser = async (req, res) => {
  const { email, name } = req.body;

  if (typeof email !== 'string' || !email || !name) {
    throw new CustomError.BadRequestError('Please provide all values');
  }

  const user = await User.findById(res.locals.user.userId);

  if (!user) {
    throw new CustomError.NotFoundError('User not found');
  }

  // Поточний email діє, доки користувач не підтвердить новий.
  const emailChanged = email !== user.email;
  if (emailChanged) {
    if (await User.exists({ email })) {
      throw new CustomError.BadRequestError('Email already exists');
    }
    if (user.pendingEmail !== email || !user.verificationToken) {
      user.pendingEmail = email;
      user.verificationToken = randomBytes(40).toString('hex');
    }
  }

  user.name = name;

  await user.save();

  if (emailChanged) {
    await sendVerificationEmail({
      email,
      verificationToken: user.verificationToken,
      origin: process.env.FRONTEND_ORIGIN,
    });
  }

  const tokenUser = createTokenUser(user);

  // Оновлюємо дані профілю в access JWT і зберігаємо чинну refresh-cookie.
  attachAccessCookieToResponse({ res, user: tokenUser });

  const msg = emailChanged
    ? 'Check your new email to confirm the address change.'
    : undefined;
  res.status(StatusCodes.OK).json({ user: tokenUser, msg });
};

const updateUserPassword = async (req, res) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    throw new CustomError.BadRequestError(
      'Please provide both values'
    );
  }

  const user = await User.findById(res.locals.user.userId).select('+password');

  if (!user) {
    throw new CustomError.UnauthenticatedError('Invalid Credentials');
  }

  const isPasswordCorrect = await user.comparePassword(oldPassword);

  if (!isPasswordCorrect) {
    throw new CustomError.UnauthenticatedError('Invalid Credentials');
  }

  user.password = newPassword;

  await user.save();

  res.status(StatusCodes.OK).json({
    msg: 'Success! Password Updated.',
  });
};

module.exports = {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
};
