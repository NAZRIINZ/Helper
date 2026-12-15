const { createApp } = require('./app');
const { prisma } = require('./config/database');
const { env } = require('./config/env');
const { logger } = require('./utils/logger');
const { createShutdownHandler } = require('./utils/shutdown');
const { storageService } = require('./utils/storage');

storageService.assertReady();

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info('API server started', {
    appName: env.APP_NAME,
    port: env.PORT,
    environment: env.NODE_ENV,
  });
});

const shutdown = createShutdownHandler({
  server,
  disconnectDb: () => prisma.$disconnect(),
  log: logger,
  timeoutMs: 10000,
});

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', { error: reason });
  shutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { error: err });
  shutdown('uncaughtException', 1);
});
