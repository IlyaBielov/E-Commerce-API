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

export const orderRouter = Router();

orderRouter
  .route('/')
  .post(authenticateUser, createOrder)
  .get(authenticateUser, authorizePermissions('admin'), getAllOrders);

// Статичний шлях оголошуємо перед /:id, щоб він не спрацював як ID.
orderRouter
  .route('/showAllMyOrders')
  .get(authenticateUser, getCurrentUserOrders);

orderRouter
  .route('/:id')
  .get(authenticateUser, getSingleOrder)
  .patch(authenticateUser, updateOrder);
