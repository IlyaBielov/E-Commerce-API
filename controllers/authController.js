const User = require('../models/User');
const { USER_ROLES } = require('../enums/userRoles');
const { StatusCodes } = require('http-status-codes');
const CustomError = require('../errors');
const { attachCookiesToResponse, createTokenUser, readToken } = require('../utils');
const { randomBytes, createHash } = require('node:crypto');
const { isEmail } = require('validator');
const sendVerificationEmail = require('../utils/sendVerificationEmail');
const Token = require('../models/Token');
const verificationTokenPattern = /^[a-f0-9]{80}$/;
const sendResetPasswordEmail = require('../utils/sendResetPasswordEmail');

const register = async (req, res) => {
  // Роль визначає сервер, тому ігноруємо role з тіла запиту.
  const { name, email, password } = req.body;

  let user = await User.findOne({ email }).select('+password');
  let status = StatusCodes.OK;

  if (!user) {
    const isFirstAccount = (await User.countDocuments({})) === 0;
    const role = isFirstAccount ? USER_ROLES.Admin : USER_ROLES.User;
    const verificationToken = randomBytes(40).toString('hex');
    try {
      user = await User.create({ name, email, password, role, verificationToken });
      status = StatusCodes.CREATED;
    } catch (error) {
      if (error.code !== 11000) throw error;
      user = await User.findOne({ email }).select('+password');
      if (!user) throw error;
    }
  }

  // Повторюємо надсилання лише для непідтвердженого акаунта з правильним паролем.
  if (status === StatusCodes.OK) {
    if (
      user.isVerified ||
      typeof password !== 'string' ||
      !(await user.comparePassword(password))
    ) {
      throw new CustomError.BadRequestError('Email already exists');
    }

    if (!verificationTokenPattern.test(user.verificationToken)) {
      const filter = { _id: user._id, isVerified: { $ne: true } };
      const updatedUser = await User.findOneAndUpdate(
        { ...filter, verificationToken: user.verificationToken ?? null },
        { $set: { verificationToken: randomBytes(40).toString('hex') } },
        { returnDocument: 'after' }
      );
      user = updatedUser || await User.findOne(filter);
      if (!user || !verificationTokenPattern.test(user.verificationToken)) {
        throw new CustomError.BadRequestError('Email already exists');
      }
    }
  }

  await sendVerificationEmail({
    email: user.email,
    verificationToken: user.verificationToken,
    origin: process.env.FRONTEND_ORIGIN,
  });

  res.status(status).json({
    msg: status === StatusCodes.CREATED
      ? 'Account created. Check your email to verify your account.'
      : 'Verification email sent again. Check your inbox.',
  });
};

const getLoginToken = async (userId, req) => {
  const existingToken = await Token.findOne({ user: userId }).sort({
    createdAt: -1,
    _id: -1,
  });
  if (existingToken) return existingToken;

  // Нові записи використовують ID користувача як унікальний ключ для upsert.
  try {
    return await Token.findOneAndUpdate(
      { _id: userId },
      {
        $setOnInsert: {
          refreshToken: randomBytes(40).toString('hex'),
          ip: req.ip,
          userAgent: req.get('User-Agent') || 'unknown',
          user: userId,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    const token = await Token.findById(userId);
    if (!token) throw error;
    return token;
  }
};

const login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new CustomError.BadRequestError(
      'Please provide email and password'
    );
  }

  // Для порівняння через bcrypt потрібен збережений хеш пароля.
  const user = await User.findOne({ email }).select('+password');

  // Однакова помилка для обох випадків приховує, чи існує акаунт.
  if (!user) {
    throw new CustomError.UnauthenticatedError('Invalid Credentials');
  }

  const isPasswordCorrect = await user.comparePassword(password);

  if (!isPasswordCorrect) {
    throw new CustomError.UnauthenticatedError('Invalid Credentials');
  }

  if (!user.isVerified) {
    throw new CustomError.UnauthenticatedError('Please verify your email');
  }

  const token = await getLoginToken(user._id, req);
  if (!token.isValid) {
    throw new CustomError.UnauthenticatedError('Invalid Credentials');
  }

  const tokenUser = createTokenUser(user);

  attachCookiesToResponse({ res, user: tokenUser, refreshToken: token.refreshToken });

  res.status(StatusCodes.OK).json({ user: tokenUser });
};

const logout = async (req, res) => {
  // Відкликаємо сесію за refresh-cookie, навіть якщо access-токен уже сплив.
  const refresh = readToken(req.signedCookies.refreshToken, 'refresh');

  if (refresh?.user?.userId && refresh.refreshToken) {
    await Token.deleteOne({
      user: refresh.user.userId,
      refreshToken: refresh.refreshToken,
    });
  }

  res.set('Cache-Control', 'no-store');

  for (const cookieName of ['token', 'accessToken', 'refreshToken']) {
    res.clearCookie(cookieName, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
    });
  }

  res.status(StatusCodes.OK).json({ msg: 'user logged out!' });
};

const verifyEmail = async (req, res) => {
  const { email, verificationToken } = req.body;

  if (
    typeof email !== 'string' ||
    typeof verificationToken !== 'string' ||
    !verificationTokenPattern.test(verificationToken)
  ) {
    throw new CustomError.UnauthenticatedError('Verification failed');
  }

  // Споживаємо токен і підтверджуємо адресу одним записом у MongoDB.
  const { matchedCount } = await User.updateOne(
    {
      verificationToken,
      $or: [
        { email, isVerified: { $ne: true } },
        { pendingEmail: email, isVerified: true },
      ],
    },
    {
      $set: { email, isVerified: true, verified: new Date() },
      $unset: { pendingEmail: 1, verificationToken: 1 },
    }
  );

  if (matchedCount === 0) {
    throw new CustomError.UnauthenticatedError('Verification failed');
  }

  res.status(StatusCodes.OK).json({ msg: 'Email verified' });
};

const forgotPassword = async (req, res) => {
  const { email } = req.body;

  if (typeof email !== 'string' || !isEmail(email)) {
    throw new CustomError.BadRequestError('Please provide a valid email');
  }

  const user = await User.findOne({ email, isVerified: true });

  if (user) {
    const token = randomBytes(32).toString('hex');

    // Оригінал токена йде в лист, у MongoDB зберігаємо лише хеш.
    user.passwordToken = createHash('sha256').update(token).digest('hex');
    user.passwordTokenExpirationDate = new Date(Date.now() + 10 * 60 * 1000);

    await user.save();

    try {
      await sendResetPasswordEmail({
        email: user.email,
        token,
        origin: process.env.FRONTEND_ORIGIN,
      });
    } catch (error) {
      console.error('Password reset email failed:', error.code || error.name);
    }
  }

  // Однакова відповідь для відомого й невідомого email.
  res.status(StatusCodes.OK).json({
    msg: 'If an account exists for this email, you will receive a password reset link.',
  });
};

const resetPassword = async (req, res) => {
  const { email, token, password } = req.body;

  if (
    typeof email !== 'string' ||
    !isEmail(email) ||
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(token) ||
    typeof password !== 'string' ||
    password.length < 6
  ) {
    throw new CustomError.BadRequestError(
      'Provide a valid reset link and a password of at least 6 characters.'
    );
  }

  const criteria = {
    email,
    isVerified: true,
    passwordToken: createHash('sha256').update(token).digest('hex'),
    passwordTokenExpirationDate: { $gt: new Date() },
  };

  const user = await User.findOne(criteria).select('+passwordToken');

  if (!user) {
    throw new CustomError.BadRequestError('Invalid or expired password reset link.');
  }

  // Перевіряємо токен і під час save(), щоб два запити не використали його.
  user.$where = criteria;
  user.password = password;
  user.passwordToken = undefined;
  user.passwordTokenExpirationDate = undefined;

  try {
    await user.save();
  } catch (error) {
    if (error.name === 'DocumentNotFoundError') {
      throw new CustomError.BadRequestError('Invalid or expired password reset link.');
    }
    throw error;
  }

  res.status(StatusCodes.OK).json({ msg: 'Password updated. You can now log in.' });
};

module.exports = { register, login, logout, verifyEmail, forgotPassword, resetPassword };
