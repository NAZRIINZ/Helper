const { logger } = require('./logger');

function createShutdownHandler({
  server,
  disconnectDb,
  log = logger,
  timeoutMs = 10000,
  onExit = (code) => process.exit(code),
}) {
  let isShuttingDown = false;

  return function shutdown(signal, exitCode = 0) {
    if (isShuttingDown) {
      return false;
    }
    isShuttingDown = true;

    log.info('Graceful shutdown initiated', { signal, exitCode });

    const forceTimer = setTimeout(() => {
      log.error('Forced shutdown after timeout', { signal, timeoutMs });
      onExit(1);
    }, timeoutMs);
    if (typeof forceTimer.unref === 'function') {
      forceTimer.unref();
    }

    server.close(async () => {
      try {
        if (typeof disconnectDb === 'function') {
          await disconnectDb();
        }
        log.info('Server and database closed cleanly', { signal });
      } catch (err) {
        log.error('Error during database disconnect', { signal, error: err });
      } finally {
        clearTimeout(forceTimer);
        onExit(exitCode);
      }
    });

    return true;
  };
}

module.exports = { createShutdownHandler };
