// as const зберігає строкові значення ролей як літеральні типи.
// Ключ Admin зручний у коді, а значення 'admin' зберігається в БД.
export const USER_ROLES = {
  User: 'user',
  Admin: 'admin',
} as const;
