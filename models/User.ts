import mongoose from 'mongoose';
import validator from 'validator';
import bcrypt from 'bcryptjs';
import { USER_ROLES } from '../enums/userRoles';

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
      validator: (email: string) => validator.isEmail(email), // Mongoose викличе функцію під час валідації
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
      validator: (email: string) => validator.isEmail(email),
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
}, {
  methods: {
    async comparePassword(candidatePassword: string) {
      // bcrypt бере сіль і параметри хешування зі збереженого хешу.
      return bcrypt.compare(candidatePassword, this.password);
    },
  },
});

// Приховуємо хеші й токени у JSON навіть після явного вибору полів.
UserSchema.set('toJSON', {
  versionKey: false,
  transform(_doc, ret) {
    Reflect.deleteProperty(ret, 'password');
    Reflect.deleteProperty(ret, 'verificationToken');
    Reflect.deleteProperty(ret, 'pendingEmail');
    Reflect.deleteProperty(ret, 'passwordToken');
  },
});


// Звичайна function дає Mongoose змогу прив’язати this до документа.
UserSchema.pre('save', async function () {
  // Під час зміни імені чи ролі зберігаємо наявний хеш.
  if (!this.isModified('password')) return;

  const salt = await bcrypt.genSalt(10); // Сіль дає різні хеші однакових паролів
  this.password = await bcrypt.hash(this.password, salt);
});

export const User = mongoose.model('User', UserSchema);
