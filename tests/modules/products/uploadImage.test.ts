import { expect, it } from '@jest/globals';
import type { Request, Response } from 'express';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { uploadImage } from '../../../src/modules/products/product.controller';
import { saveImage } from '../../../src/shared/storage/localStorage.service';
import { BadRequestError } from '../../../src/shared/errors';

const pixel = () => sharp({ create: { width: 2, height: 2, channels: 3, background: 'blue' } });

it.each(['jpeg', 'png', 'webp'] as const)(
  'stores a decoded %s under a generated name',
  async format => {
    const data = await pixel().toFormat(format).toBuffer();
    const url = await saveImage(data, 'image/' + format);
    const path = join(process.cwd(), 'public', url);
    try {
      expect(url).toMatch(new RegExp('^/uploads/[a-f0-9-]{36}[.]' + format + '$'));
      expect((await sharp(await readFile(path)).metadata()).format).toBe(format);
    } finally {
      await unlink(path);
    }
  }
);

it('rejects a mismatched type or a broken image', async () => {
  const data = await pixel().png().toBuffer();
  await expect(saveImage(Buffer.alloc(0), 'image/png')).rejects.toThrow(BadRequestError);
  await expect(saveImage(data, 'image/jpeg')).rejects.toThrow(BadRequestError);
  await expect(saveImage(Buffer.from('text'), 'image/png')).rejects.toThrow(BadRequestError);
  await expect(saveImage(data.subarray(0, data.length - 20), 'image/png')).rejects.toThrow(
    BadRequestError
  );
});

it('rejects multiple files', async () => {
  const req = { files: { image: [{}, {}] } } as unknown as Request;
  await expect(uploadImage(req, {} as Response)).rejects.toThrow(BadRequestError);
});
