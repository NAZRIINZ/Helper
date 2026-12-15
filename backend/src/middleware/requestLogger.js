const { logger } = require('../utils/logger');

function createRequestLogger(log = logger) {
  return function requestLogger(req, res, next) {
    const startNs = process.hrtime.bigint();

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      const route = (req.originalUrl || req.url || '/').split('?')[0];
      const status = res.statusCode;

      const meta = {
        requestId: req.requestId || null,
        method: req.method,
        route,
        status,
        durationMs: Math.round(durationMs * 100) / 100,
      };

      if (status >= 500) {
        log.error('HTTP request failed', meta);
      } else if (status >= 400) {
        log.warn('HTTP request warning', meta);
      } else {
        log.info('HTTP request completed', meta);
      }
    });

    next();
  };
}

const requestLogger = createRequestLogger();

module.exports = {
  createRequestLogger,
  requestLogger,
};
