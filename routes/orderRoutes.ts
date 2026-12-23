import { Router } from 'express';

import {
  authenticateUser,
  authorizePermissions,
} from '../middleware/authentication';

import {
  getAllOrders,
  getSingleOrder,
  getCurrentUserOrders,
  createOrder,
  updateOrder,
} from '../controllers/orderController';
import { USER_ROLES } from '../enums/userRoles';
import { loadOrder } from '../middleware/loadOrder';
import { validateBody } from '../middleware/validateBody';
import { createOrderSchema, updateOrderSchema } from '../validators/order';

export const orderRouter = Router();

orderRouter
  .route('/')
  .post(authenticateUser, validateBody(createOrderSchema), createOrder)
  .get(authenticateUser, authorizePermissions(USER_ROLES.Admin), getAllOrders);

// Статичний шлях оголошуємо перед /:id, щоб він не спрацював як ID.
orderRouter
  .route('/showAllMyOrders')
  .get(authenticateUser, getCurrentUserOrders);

orderRouter
  .route('/:id')
  .get(authenticateUser, loadOrder, getSingleOrder)
  .patch(authenticateUser, loadOrder, validateBody(updateOrderSchema), updateOrder);
