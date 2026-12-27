import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { BadRequestError } from '../errors';

const formats = new Map([
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export async function saveImage(data: Buffer, mime: string) {
  const format = formats.get(mime);
  if (!format || !data.length) throw new BadRequestError('Please upload an image');

  // Перевіряємо формат і декодуємо весь файл до запису в публічний каталог.
  const image = sharp(data, { limitInputPixels: 25_000_000 });
  const metadata = await image.metadata().catch(() => null);
  if (metadata?.format !== format) throw new BadRequestError('Invalid image format');

  const bytes = await image
    .rotate()
    .toBuffer()
    .catch(() => {
      throw new BadRequestError('Invalid image data');
    });
  const name = `${randomUUID()}.${format}`;
  const directory = join(process.cwd(), 'public', 'uploads');
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, name), bytes, { flag: 'wx' });
  return `/uploads/${name}`;
}
