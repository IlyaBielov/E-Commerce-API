const CustomError = require('../errors');
const { readToken } = require('../utils/jwt');

const authenticateUser = async (req, res, next) => {
  let token;
  // check header
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }
  // check cookies
  else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  const access = readToken(token, 'access');
  if (!access?.user?.userId) {
    throw new CustomError.UnauthenticatedError('Authentication invalid');
  }

  res.locals.user = access.user;
  next();
};

const authorizeRoles = (...roles) => {
  return (_req, res, next) => {
    if (!res.locals.user) {
      throw new CustomError.UnauthenticatedError('Authentication invalid');
    }

    if (!roles.includes(res.locals.user.role)) {
      throw new CustomError.UnauthorizedError(
        'Unauthorized to access this route'
      );
    }
    next();
  };
};

module.exports = { authenticateUser, authorizeRoles };
