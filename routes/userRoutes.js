const express = require('express');
const router = express.Router();
const { authenticateUser, authorizePermissions } = require('../middleware/authentication');

const {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
} = require('../controllers/userController');

router
  .route('/')
  .get(authenticateUser, authorizePermissions('admin'), getAllUsers);
// Статичні шляхи на кшталт /showMe оголошуємо вище, щоб вони не стали id.
router.route('/:id').get(authenticateUser, getSingleUser);

module.exports = router;
