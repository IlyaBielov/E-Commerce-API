import fileUpload from 'express-fileupload';
import { Router } from 'express';
import { USER_ROLES } from '../../shared/types/roles';
import { authenticateUser } from '../auth/auth.middleware';
import { authorizePermissions } from '../../shared/middleware/authorize.middleware';
import { validateBody } from '../../shared/middleware/validateBody.middleware';
import { createProductSchema, updateProductSchema } from './product.dto';
import {
  createProduct,
  getAllProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
  uploadImage,
} from './product.controller';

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
  .post(
    authenticateUser,
    authorizePermissions(USER_ROLES.Admin),
    fileUpload({ limits: { fileSize: 1024 * 1024 }, abortOnLimit: true }),
    uploadImage
  );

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
