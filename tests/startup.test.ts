import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { EventEmitter } from 'node:events';
import connectDB from '../src/db/connect';

const listen = jest.fn();
const connect = jest.fn<(url: string) => Promise<void>>();
const disconnect = jest.fn<() => Promise<void>>();
const tick = () => new Promise(resolve => setImmediate(resolve));

function startServer() {
  jest.isolateModules(() => {
    jest.doMock('dotenv/config', () => ({}));
    jest.doMock('../src/app', () => ({ createApp: () => ({ listen }) }));
    jest.doMock('../src/db/connect', () => connect);
    jest.doMock('mongoose', () => ({ disconnect }));
    jest.requireActual('../src/server');
  });
}

const originalExitCode = process.exitCode;

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  connect.mockResolvedValue(undefined);
  disconnect.mockResolvedValue(undefined);
});

afterEach(() => {
  process.exitCode = originalExitCode;
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

it('requires a MongoDB URL before connecting', () => {
  expect(() => connectDB(undefined)).toThrow('MONGO_URL is required');
});

it.each(['SIGINT', 'SIGTERM'] as const)('drains HTTP before disconnecting on %s', async signal => {
  const connection = Promise.withResolvers<void>();
  connect.mockReturnValue(connection.promise);
  const server = Object.assign(new EventEmitter(), {
    close: jest.fn<(done: () => void) => void>(),
    closeAllConnections: jest.fn(),
  });
  listen.mockReturnValue(server);
  const handlers = jest.spyOn(process, 'once');
  startServer();
  expect(connect).toHaveBeenCalledWith('mongodb://127.0.0.1:27017/test');
  expect(listen).not.toHaveBeenCalled();
  connection.resolve();
  await tick();
  expect(listen).toHaveBeenCalledWith(5000);
  server.emit('listening');
  await tick();

  jest.useFakeTimers();
  const shutdown = handlers.mock.calls.find(([name]) => name === signal)![1];
  shutdown();
  expect(server.close).toHaveBeenCalledTimes(1);
  expect(disconnect).not.toHaveBeenCalled();
  if (signal === 'SIGTERM') {
    jest.advanceTimersByTime(10000);
    expect(server.closeAllConnections).toHaveBeenCalledTimes(1);
  }
  server.close.mock.calls[0][0]();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('reports a failed database connection and exits unsuccessfully', async () => {
  connect.mockRejectedValue(new Error('Connection failed'));
  startServer();
  await tick();
  expect(listen).not.toHaveBeenCalled();
  expect(process.exitCode).toBe(1);
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('handles a failed bind and hides production error details', async () => {
  jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'production' });
  const server = new EventEmitter();
  listen.mockReturnValue(server);
  disconnect.mockRejectedValue(new Error('disconnect details'));
  startServer();
  await tick();
  server.emit('error', new Error('bind details'));
  await tick();
  expect(process.exitCode).toBe(1);
  expect(console.error).toHaveBeenCalledWith('Server startup failed', '');
  expect(console.error).toHaveBeenCalledWith('MongoDB disconnect failed', '');
});
