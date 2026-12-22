const jwt = require('jsonwebtoken');

const createJWT = ({ payload, expiresIn = process.env.JWT_LIFETIME }) => {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });
};

// verify повертає дані JWT або кидає помилку, якщо токен недійсний.
const isTokenValid = ({ token }) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

const oneDay = 24 * 60 * 60 * 1000;
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  signed: true,
};

const attachAccessCookieToResponse = ({ res, user }) => {
  const accessTokenJWT = createJWT({
    payload: { type: 'access', user },
    expiresIn: '1d',
  });

  res.cookie('accessToken', accessTokenJWT, {
    ...cookieOptions,
    maxAge: oneDay,
  });
};

const attachCookiesToResponse = ({ res, user, refreshToken }) => {
  const refreshTokenJWT = createJWT({
    payload: { type: 'refresh', user, refreshToken },
    expiresIn: '30d',
  });
  attachAccessCookieToResponse({ res, user });
  res.cookie('refreshToken', refreshTokenJWT, {
    ...cookieOptions,
    maxAge: 30 * oneDay,
  });
};

const readToken = (token, expectedType) => {
  if (!token) return null;

  try {
    const payload = isTokenValid({ token });
    // Тип у payload визначає, для чого сервер може використати цей JWT.
    return payload.type === expectedType ? payload : null;
  } catch {
    return null;
  }
};

module.exports = {
  createJWT,
  isTokenValid,
  attachAccessCookieToResponse,
  attachCookiesToResponse,
  readToken
};
