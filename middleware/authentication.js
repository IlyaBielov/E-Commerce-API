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
    req.user = access.user;
    res.locals.user = req.user; // Типізовані контролери беруть користувача звідси.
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

  req.user = createTokenUser(user);
  res.locals.user = req.user; // Після refresh контролери отримують той самий формат.
  // Під час поновлення залишаємо початковий строк дії refresh-cookie.
  attachAccessCookieToResponse({ res, user: req.user });
  next();
};

const authorizePermissions = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    throw new UnauthorizedError(
      'Unauthorized to access this route'
    );
  }

  next();
};

module.exports = { authenticateUser, authorizePermissions };
