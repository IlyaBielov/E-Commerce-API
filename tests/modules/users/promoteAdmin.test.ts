import { afterEach, expect, it, jest } from '@jest/globals';

const oldExitCode = process.exitCode;
afterEach(() => {
  process.exitCode = oldExitCode;
  jest.restoreAllMocks();
});

it.each(['missing', 'verified', 'unverified', 'failure'])(
  'runs the admin CLI for %s',
  async scenario => {
    const supplied = scenario !== 'missing';
    const email = 'admin@example.com';
    const connect = jest.fn();
    const promote = jest.fn();
    const disconnect = jest.fn();
    jest.replaceProperty(process, 'argv', ['node', 'promoteAdmin', ...(supplied ? [email] : [])]);
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.isolateModules(() => {
      jest.doMock('dotenv/config', () => ({}));
      jest.doMock('mongoose', () => ({ disconnect }));
      jest.doMock('../../../src/db/connect', () => connect);
      jest.doMock('../../../src/services', () => ({ userService: { promoteAdmin: promote } }));
      const { NotFoundError } = jest.requireActual<typeof import('../../../src/shared/errors')>(
        '../../../src/shared/errors'
      );
      if (scenario === 'unverified')
        promote.mockImplementationOnce(() => {
          throw new NotFoundError('Verified account not found');
        });
      if (scenario === 'failure')
        connect.mockImplementationOnce(() => {
          throw new Error('sensitive');
        });
      jest.requireActual('../../../src/scripts/promoteAdmin');
    });
    await new Promise(resolve => setImmediate(resolve));
    expect(disconnect).toHaveBeenCalledTimes(supplied ? 1 : 0);
    if (scenario === 'failure') {
      expect(logError).toHaveBeenCalledWith('Could not grant administrator role.');
      return;
    }
    if (scenario === 'unverified')
      expect(logError).toHaveBeenCalledWith('Verified account not found');
    if (supplied) {
      expect(promote).toHaveBeenCalledWith(email);
    } else {
      expect(connect).not.toHaveBeenCalled();
      expect(process.exitCode).toBe(1);
    }
  }
);
