const express = require('express');
const router = express.Router();

const {
  getAllUsers,
  getSingleUser,
  showCurrentUser,
  updateUser,
  updateUserPassword,
} = require('../controllers/userController');

router.route('/').get(getAllUsers);
// Статичні шляхи на кшталт /showMe оголошуємо вище, щоб вони не стали id.
router.route('/:id').get(getSingleUser);

module.exports = router;
