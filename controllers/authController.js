const User = require('../models/User');
const { StatusCodes } = require('http-status-codes');
const CustomError = require('../errors');

const register = async (req, res) => {
  // Роль визначає сервер, тому ігноруємо role з тіла запиту.
  const { name, email, password } = req.body;

  const emailAlreadyExists = await User.findOne({ email });

  if (emailAlreadyExists) {
    throw new CustomError.BadRequestError('Email already exists');
  }

  const isFirstAccount = (await User.countDocuments({})) === 0;
  const role = isFirstAccount ? 'admin' : 'user';

  const user = await User.create({ name, email, password, role });

  // Вибираємо поля явно, щоб хеш пароля не потрапив у відповідь.
  res.status(StatusCodes.CREATED).json({
    user: {
      name: user.name,
      email: user.email,
      role: user.role,
      userId: user._id,
    },
  });
};

const login = (req, res) => {
  res.send('Login');
};

const logout = (req, res) => {
  res.send('Logout');
};

module.exports = { register, login, logout };
