import { afterEach, expect, it, jest } from '@jest/globals';
import connectDB from '../db/connect';

afterEach(() => {
  jest.restoreAllMocks();
});

it('requires a MongoDB URL before connecting', () => {
  expect(() => connectDB(undefined)).toThrow('MONGO_URL is required');
});

it.each([
  { connected: true, port: '5100' },
  { connected: true, port: '' },
  { connected: false, port: '5100' },
])('waits for MongoDB (connected: $connected, PORT: "$port")', async ({ connected, port }) => {
  jest.replaceProperty(process, 'env', { ...process.env, MONGO_URL: 'mongodb://localhost/test', PORT: port });
  jest.spyOn(console, 'log').mockImplementation(() => {});
  const listen = jest.fn((_port: string | number, ready: () => void) => ready());
  const connection = Promise.withResolvers<void>();
  const connect = jest.fn((_url: string) => connection.promise);
  jest.isolateModules(() => {
    jest.doMock('dotenv/config', () => ({}));
    jest.doMock('../createApp', () => ({ createApp: () => ({ listen }) }));
    jest.doMock('../db/connect', () => connect);
    jest.requireActual('../app');
  });

  expect(connect).toHaveBeenCalledWith('mongodb://localhost/test');
  expect(listen).not.toHaveBeenCalled();
  if (connected) {
    connection.resolve();
    await connection.promise;
    expect(listen).toHaveBeenCalledWith(port || 5000, expect.any(Function));
  } else {
    const failure = new Error('Connection failed');
    connection.reject(failure);
    await expect(connection.promise).rejects.toBe(failure);
    expect(listen).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith(failure);
  }
});
