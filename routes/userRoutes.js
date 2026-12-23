const express = require('express');
const router = express.Router();
const { authenticateUser, authorizePermissions } = require('../middleware/authentication');
const { USER_ROLES } = require('../enums/userRoles');

const {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
} = require('../controllers/userController');

router
  .route('/')
  .get(authenticateUser, authorizePermissions(USER_ROLES.Admin), getAllUsers);

router
  .route('/showMe')
  .get(authenticateUser, showCurrentUser);

router
  .route('/updateUser')
  .patch(authenticateUser, updateUser);

router
  .route('/updateUserPassword')
  .patch(authenticateUser, updateUserPassword);

// Статичні шляхи на кшталт /showMe оголошуємо вище, щоб вони не стали id.
router
  .route('/:id')
  .get(authenticateUser, getSingleUser);


module.exports = router;
