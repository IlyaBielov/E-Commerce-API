const { UnauthenticatedError, UnauthorizedError } = require('../errors');
const { isTokenValid } = require('../utils');

const authenticateUser = (req, res, next) => {
  const token = req.signedCookies.token;
  if (!token) {
    throw new UnauthenticatedError('Authentication Invalid');
  }

  try {
    const { name, userId, role } = isTokenValid({ token });
    req.user = { name, userId, role };
  } catch {
    throw new UnauthenticatedError('Authentication Invalid');
  }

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
