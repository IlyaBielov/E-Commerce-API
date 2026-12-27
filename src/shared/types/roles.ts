// as const зберігає строкові значення ролей як літеральні типи.
// Ключ Admin зручний у коді, а значення 'admin' зберігається в БД.
export const USER_ROLES = {
  User: 'user',
  Admin: 'admin',
} as const;

// Беремо об'єднання значень ролей за всіма ключами об'єкта.
export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];
