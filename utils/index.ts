const {
  createJWT,
  isTokenValid,
  attachAccessCookieToResponse,
  attachCookiesToResponse,
  readToken
} = require('./jwt');
const createTokenUser = require('./createTokenUser');
const { checkPermissions } = require('./checkPermissions');


module.exports = {
  createJWT,
  isTokenValid,
  attachAccessCookieToResponse,
  attachCookiesToResponse,
  createTokenUser,
  checkPermissions,
  readToken
};
