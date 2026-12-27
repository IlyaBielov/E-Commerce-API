import { Router } from 'express';

import { authenticateUser } from '../auth/auth.middleware';
import { authorizePermissions } from '../../shared/middleware/authorize.middleware';

import {
  getAllOrders,
  getSingleOrder,
  getCurrentUserOrders,
  createOrder,
  updateOrder,
} from './order.controller';
import { USER_ROLES } from '../../shared/types/roles';
import { loadOrder } from './order.middleware';
import { validateBody } from '../../shared/middleware/validateBody.middleware';
import { createOrderSchema, updateOrderSchema } from './order.dto';

export const orderRouter = Router();

orderRouter
  .route('/')
  .post(authenticateUser, validateBody(createOrderSchema), createOrder)
  .get(authenticateUser, authorizePermissions(USER_ROLES.Admin), getAllOrders);

// Статичний шлях оголошуємо перед /:id, щоб він не спрацював як ID.
orderRouter.route('/showAllMyOrders').get(authenticateUser, getCurrentUserOrders);

orderRouter
  .route('/:id')
  .get(authenticateUser, loadOrder, getSingleOrder)
  .patch(authenticateUser, loadOrder, validateBody(updateOrderSchema), updateOrder);
