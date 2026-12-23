const { UnauthenticatedError, UnauthorizedError } = require('../errors');
const User = require('../models/User');
const Token = require('../models/Token');
const {
  createTokenUser,
  attachAccessCookieToResponse,
  readToken
} = require('../utils');

const authenticateUser = async (req, res, next) => {
  const { accessToken, refreshToken } = req.signedCookies;

  // Чинний access JWT дає змогу пропустити запит до MongoDB.
  const access = readToken(accessToken, 'access');
  if (access?.user?.userId) {
    res.locals.user = access.user; // Контролери читають користувача через locals.
    return next();
  }

  const refresh = readToken(refreshToken, 'refresh');
  if (!refresh?.user?.userId || !refresh.refreshToken) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  // Підписаний refresh JWT працює, поки сесія є чинною в MongoDB.
  const session = await Token.exists({
    user: refresh.user.userId,
    refreshToken: refresh.refreshToken,
    isValid: true,
  });

  if (!session) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  const user = await User.findById(refresh.user.userId);
  if (!user?.isVerified) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  res.locals.user = createTokenUser(user); // Після refresh формат користувача той самий.
  // Під час поновлення залишаємо початковий строк дії refresh-cookie.
  attachAccessCookieToResponse({ res, user: res.locals.user });
  next();
};

/** @param {...import('../types/user').UserRole} roles */
const authorizePermissions = (...roles) => (_req, res, next) => {
  if (!res.locals.user) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  if (!roles.includes(res.locals.user.role)) {
    throw new UnauthorizedError(
      'Unauthorized to access this route'
    );
  }

  next();
};

module.exports = { authenticateUser, authorizePermissions };
