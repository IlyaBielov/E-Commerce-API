import { Router } from 'express';
import { USER_ROLES } from '../enums/userRoles';
import { authenticateUser, authorizePermissions } from '../middleware/authentication';
import { validateBody } from '../middleware/validateBody';
import { createProductSchema, updateProductSchema } from '../validators/product';
import {
  createProduct,
  getAllProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
  uploadImage,
} from '../controllers/productController';
import { getSingleProductReviews } from '../controllers/reviewController';

export const productRouter = Router();

productRouter
  .route('/')
  .get(getAllProducts)
  .post(
    authenticateUser,
    authorizePermissions(USER_ROLES.Admin),
    validateBody(createProductSchema),
    createProduct
  );

// Статичний маршрут реєструємо перед параметризованим шляхом /:id.
productRouter
  .route('/uploadImage')
  .post(authenticateUser, authorizePermissions(USER_ROLES.Admin), uploadImage);

productRouter
  .route('/:id')
  .get(getSingleProduct)
  .patch(
    authenticateUser,
    authorizePermissions(USER_ROLES.Admin),
    validateBody(updateProductSchema),
    updateProduct
  )
  .delete(authenticateUser, authorizePermissions(USER_ROLES.Admin), deleteProduct);

productRouter.get('/:id/reviews', getSingleProductReviews);
