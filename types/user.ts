import type { USER_ROLES } from '../enums/userRoles';

// Беремо об'єднання значень ролей за всіма ключами об'єкта.
export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];
