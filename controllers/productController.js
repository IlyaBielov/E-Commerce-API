const Product = require('../models/Product');
const { StatusCodes } = require('http-status-codes');
const CustomError = require('../errors');
const path = require('path');
const { randomUUID } = require('crypto');

const createProduct = async (req, res) => {
  req.body.user = req.user.userId;

  const product = await Product.create(req.body);

  res.status(StatusCodes.CREATED).json({ product });
};

const getAllProducts = async (req, res) => {
  const products = await Product.find({});

  res.status(StatusCodes.OK).json({
    products,
    count: products.length,
  });
};

const getSingleProduct = async (req, res) => {
  const { id: productId } = req.params;

  const product = await Product.findById(productId)
    .populate('reviews');

  if (!product) {
    throw new CustomError.NotFoundError(
      `No product with id : ${productId}`
    );
  }

  res.status(StatusCodes.OK).json({ product });
};

const updateProduct = async (req, res) => {
  const { id: productId } = req.params;

  const product = await Product.findByIdAndUpdate(
    productId,
    req.body,
    {
      returnDocument: 'after',
      runValidators: true,
    }
  );

  if (!product) {
    throw new CustomError.NotFoundError(
      `No product with id : ${productId}`
    );
  }

  res.status(StatusCodes.OK).json({ product });
};

const deleteProduct = async (req, res) => {
  const { id: productId } = req.params;

  const product = await Product.findById(productId);

  if (!product) {
    throw new CustomError.NotFoundError(
      `No product with id : ${productId}`
    );
  }

  // Видаляємо документ, щоб спрацював хук очищення відгуків.
  await product.deleteOne();

  res.status(StatusCodes.OK).json({
    msg: 'Success! Product removed.',
  });
};

const uploadImage = async (req, res) => {
  const productImage = req.files?.image;

  if (!productImage || Array.isArray(productImage)) {
    throw new CustomError.BadRequestError('Please upload one image');
  }

  const allowedTypes = {
    'image/jpeg': '.jpeg',
    'image/png': '.png',
    'image/webp': '.webp',
  };

  const extension = allowedTypes[productImage.mimetype];

  if (!extension) {
    throw new CustomError.BadRequestError('Please upload an image');
  }

  // UUID запобігає перезапису файлів з однаковими назвами.
  const fileName = `${randomUUID()}${extension}`;

  const imagePath = path.join(
    __dirname,
    '../public/uploads',
    fileName
  );

  await productImage.mv(imagePath);

  res.status(StatusCodes.OK).json({
    image: `/uploads/${fileName}`,
  });
};


module.exports = {
  createProduct,
  getAllProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
  uploadImage,
};
