import type { CreateProductBody, UpdateProductBody, ProductsQuery } from './product.dto';
import type { ProductRepository } from './product.repository.interface';
import type { Repositories, UnitOfWork } from '../../shared/unitOfWork';
import { NotFoundError, ConflictError } from '../../shared/errors';

const missing = (id: string) => new NotFoundError(`No product with id : ${id}`);

export async function requireProduct(products: ProductRepository, id: string) {
  const product = await products.findById(id);
  if (!product) throw missing(id);
  return product;
}

export function createProductService(
  { products, reviews }: Pick<Repositories, 'products' | 'reviews'>,
  unit: UnitOfWork
) {
  return {
    createProduct: (body: CreateProductBody, user: string) => products.create({ ...body, user }),
    getAllProducts: () => products.findAll(),
    async getProductsPage({ page, limit }: ProductsQuery) {
      const skip = (page - 1) * limit;

      const items = await products.findAll(skip, limit);
      const totalProducts = await products.countAll();

      return {
        items,
        totalProducts,
        totalPages: Math.ceil(totalProducts / limit),
      };
    },
    async getSingleProduct(id: string) {
      const product = await requireProduct(products, id);
      return { ...product, reviews: await reviews.findByProduct(product.id) };
    },
    async updateProduct(id: string, body: UpdateProductBody) {
      const product = await products.update(id, body);
      if (!product) throw missing(id);
      return product;
    },
    deleteProduct(id: string) {
      return unit.execute(async tx => {
        const product = await requireProduct(tx.products, id);
        await tx.reviews.removeByProduct(product.id);
        await tx.products.remove(product.id);
      });
    },
  };
}

export async function reserveProducts(
  quantities: Map<string, number>,
  products: ProductRepository
) {
  const catalog = await products.findByIds([...quantities.keys()]);
  const byId = new Map(catalog.map(product => [product.id, product]));
  const lines = Array.from(quantities, ([id, amount]) => {
    const product = byId.get(id);
    if (!product) throw missing(id);
    if (!Number.isSafeInteger(product.price) || product.price < 0) {
      throw new ConflictError('Invalid catalog price');
    }
    return { product, amount };
  });
  if ((await products.decrementStock(lines)) !== lines.length)
    throw new ConflictError('Insufficient inventory');
  return lines;
}
