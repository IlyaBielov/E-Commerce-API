const mongoose = require('mongoose');
const validator = require('validator');
const bcrypt = require('bcryptjs');
const { USER_ROLES } = require('../enums/userRoles');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide name'],
    minLength: 3,
    maxLength: 50,
  },
  email: {
    type: String,
    required: [true, 'Please provide email'],
    unique: true, // Унікальний індекс MongoDB блокує дублікати під час запису
    validate: {
      validator: validator.isEmail, // Mongoose викличе функцію під час валідації
      message: 'Please provide valid email',
    },
  },
  password: {
    type: String,
    required: [true, 'Please provide password'],
    minLength: 6,
    select: false,
  },
  role: {
    type: String,
    enum: Object.values(USER_ROLES),
    default: USER_ROLES.User, // Якщо роль не передали, користувач не отримує прав адміна
  },
  verificationToken: String,
  pendingEmail: {
    type: String,
    validate: {
      validator: validator.isEmail,
      message: 'Please provide valid email',
    },
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  verified: Date,
  passwordToken: { type: String, select: false },
  passwordTokenExpirationDate: Date,
});

// Приховуємо хеші й токени у JSON навіть після явного вибору полів.
UserSchema.set('toJSON', {
  versionKey: false,
  transform(doc, ret) {
    delete ret.password;
    delete ret.verificationToken;
    delete ret.pendingEmail;
    delete ret.passwordToken
  },
});

// Звичайна function дає Mongoose змогу прив’язати this до документа.
UserSchema.pre('save', async function () {
  // Під час зміни імені чи ролі зберігаємо наявний хеш.
  if (!this.isModified('password')) return;

  const salt = await bcrypt.genSalt(10); // Сіль дає різні хеші однакових паролів
  this.password = await bcrypt.hash(this.password, salt);
});

// bcrypt бере сіль і параметри хешування зі збереженого хешу.
UserSchema.methods.comparePassword = async function (candidatePassword) {
  const isMatch = await bcrypt.compare(candidatePassword, this.password);

  return isMatch;
};

module.exports = mongoose.model('User', UserSchema);
