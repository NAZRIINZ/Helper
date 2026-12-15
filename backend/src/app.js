const cors = require('cors');
const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const { env } = require('./config/env');
const { prisma } = require('./config/database');
const { errorHandler } = require('./middleware/errorHandler');
const { requestIdMiddleware } = require('./middleware/requestId');
const { requestLogger } = require('./middleware/requestLogger');
const { storageService } = require('./utils/storage');
const authRoutes = require('./modules/auth/auth.routes');
const territoryRoutes = require('./modules/territories/territory.routes');
const franchiseRoutes = require('./modules/franchises/franchise.routes');
const workerRoutes = require('./modules/workers/worker.routes');
const serviceRoutes = require('./modules/services/service.routes');
const bookingRoutes = require('./modules/bookings/booking.routes');
const financeRoutes = require('./modules/finance/finance.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');

function createApp(options = {}) {
  const app = express();
  const activeStorage = options.storageService || storageService;
  const checkDatabase = options.checkDatabase || (() => prisma.$queryRaw`SELECT 1`);
  app.set('trust proxy', 1);

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (options.requestLogger) {
    app.use(options.requestLogger);
  } else if (env.NODE_ENV !== 'test') {
    app.use(requestLogger);
  }

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.get('/health/live', (_req, res) => {
    res.json({
      success: true,
      status: 'alive',
      service: 'the-helper-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/health/ready', async (_req, res) => {
    let dbReady = false;
    let storageReady = false;

    try {
      await checkDatabase();
      dbReady = true;
    } catch {
      dbReady = false;
    }

    try {
      activeStorage.assertReady();
      storageReady = true;
    } catch {
      storageReady = false;
    }

    const ready = dbReady && storageReady;
    res.status(ready ? 200 : 503).json({
      success: ready,
      status: ready ? 'ready' : 'not_ready',
      service: 'the-helper-api',
      checks: {
        database: dbReady ? 'ready' : 'unavailable',
        storage: storageReady ? 'ready' : 'not_configured',
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/health', async (_req, res) => {
    let dbConnected = false;
    let storageReady = false;

    try {
      await checkDatabase();
      dbConnected = true;
    } catch {
      dbConnected = false;
    }

    try {
      activeStorage.assertReady();
      storageReady = true;
    } catch {
      storageReady = false;
    }

    const healthy = dbConnected && storageReady;
    res.status(healthy ? 200 : 503).json({
      success: healthy,
      service: 'the-helper-api',
      environment: env.NODE_ENV,
      database: dbConnected ? 'connected' : 'disconnected',
      storage: storageReady ? 'ready' : 'not_configured',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/territories', territoryRoutes);
  app.use('/api/v1/franchises', franchiseRoutes);
  app.use('/api/v1/workers', workerRoutes);
  app.use('/api/v1/services', serviceRoutes);
  app.use('/api/v1/bookings', bookingRoutes);
  app.use('/api/v1/finance', financeRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      code: 'ROUTE_NOT_FOUND',
      message: 'API endpoint not found',
      requestId: req.requestId,
    });
  });

  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
