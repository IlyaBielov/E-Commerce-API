const User = require('../models/User');
const { StatusCodes } = require('http-status-codes');
const CustomError = require('../errors');

const getAllUsers = async (req, res) => {
  // Фільтр виключає адмінів зі списку, але не перевіряє права запитувача.
  const users = await User.find({ role: 'user' });

  res.status(StatusCodes.OK).json({ users });
};

const getSingleUser = async (req, res) => {
  const user = await User.findById(req.params.id);

  // Для коректного ID без відповідного документа findById повертає null.
  if (!user) {
    throw new CustomError.NotFoundError(
      `No user with id : ${req.params.id}`
    );
  }

  res.status(StatusCodes.OK).json({ user });
};

const showCurrentUser = (req, res) => {
  res.send('Show Current User');
};

const updateUser = (req, res) => {
  res.send('Update User');
};

const updateUserPassword = (req, res) => {
  res.send('Update User Password');
};

module.exports = {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
};
