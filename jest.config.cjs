module.exports = {
  testEnvironment: 'node',
  coverageThreshold: {
    global: {
      statements: 100,
      branches: 100,
      functions: 100,
      lines: 100,
    },
  },
  coverageReporters: ['html', 'lcov', 'text', 'json', 'json-summary', 'clover'],
  collectCoverageFrom: ['app.ts', 'createApp.ts', '{controllers,db,enums,errors,middleware,models,routes,utils,validators}/**/*.ts'],
  transform: {
    '^.+\\.ts$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript' } } }],
  },
};
