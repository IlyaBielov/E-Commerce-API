import { expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { join } from 'node:path';
import { StatusCodes } from 'http-status-codes';
import { uploadImage } from '../../controllers/productController';
import { BadRequestError } from '../../errors';

it.each(['jpeg', 'png', 'webp'])('saves a %s image under a generated name', async extension => {
  const mv = jest.fn<(path: string) => Promise<void>>().mockResolvedValue(undefined);
  const image = { name: 'original.jpg', mimetype: 'image/' + extension, mv };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

  await uploadImage({ files: { image } } as unknown as Request, res as unknown as Response);

  const body = res.json.mock.calls[0][0] as { image: string };
  expect(res.status).toHaveBeenCalledWith(StatusCodes.OK);
  expect(body.image).toMatch(new RegExp('^/uploads/[a-f0-9-]{36}[.]' + extension + '$'));
  expect(mv).toHaveBeenCalledTimes(1);
  expect(mv).toHaveBeenCalledWith(join(__dirname, '../../public', body.image));
});

it('rejects multiple files', async () => {
  const req = { files: { image: [{}, {}] } } as unknown as Request;
  await expect(uploadImage(req, {} as Response)).rejects.toThrow(BadRequestError);
});
