import type { USER_ROLES } from '../enums/userRoles';

// [number] бере об'єднання всіх значень зі списку ролей.
export type UserRole = (typeof USER_ROLES)[number];
