import { createRequire } from 'module';
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';
import { createLogger, redactSensitive } from '../src/utils/logger.js';
import { createShutdownHandler } from '../src/utils/shutdown.js';
import { createStorageService } from '../src/utils/storage.js';
import { resolveRequestId } from '../src/middleware/requestId.js';
import { createRequestLogger } from '../src/middleware/requestLogger.js';

const require = createRequire(import.meta.url);
const { errorHandler } = require('../src/middleware/errorHandler.js');

describe('Phase 11 Stage 5: Logging, Monitoring & Operational Error Handling', () => {
  const app = createApp();

  it('generates valid request IDs, returns X-Request-Id header, and rejects unsafe client IDs', async () => {
    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();

    const unsafe = resolveRequestId('bad\nid with spaces;drop');
    expect(unsafe).not.toContain('bad');
    expect(unsafe.length).toBeGreaterThanOrEqual(8);

    const safe = resolveRequestId('proxy-req-123456');
    expect(safe).toBe('proxy-req-123456');
  });

  it('logs structured JSON with requestId, method, route, status, and durationMs', async () => {
    const lines = [];
    const testLogger = createLogger({
      nodeEnv: 'production',
      level: 'info',
      write: (_lvl, line) => lines.push(JSON.parse(line)),
    });

    const loggedApp = createApp({ requestLogger: createRequestLogger(testLogger) });
    const res = await request(loggedApp)
      .get('/health/live?token=secret-query')
      .set('X-Request-Id', 'trace-abc-12345');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('trace-abc-12345');
    expect(lines.length).toBe(1);
    expect(lines[0]).toMatchObject({
      level: 'info',
      requestId: 'trace-abc-12345',
      method: 'GET',
      route: '/health/live',
      status: 200,
    });
    expect(typeof lines[0].durationMs).toBe('number');
    expect(lines[0].timestamp).toBeTruthy();
  });

  it('redacts passwords, OTPs, tokens, headers, connection strings, credentials, and buffers', () => {
    const sanitized = redactSensitive({
      password: 'MySecretPassword!',
      otp: '123456',
      accessToken: 'jwt-access-token',
      refreshToken: 'jwt-refresh-token',
      authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.abc.def',
      cookie: 'session=xyz',
      STORAGE_SECRET_ACCESS_KEY: 'r2-secret',
      databaseUrl: 'postgresql://postgres:supersecret@db.internal:5432/helpers',
      file: Buffer.from('kyc-bytes'),
      nested: {
        message: 'Failed connecting to postgresql://user:pass@localhost:5432/helpers',
        header: 'Bearer abcdef123456',
      },
    });

    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.otp).toBe('[REDACTED]');
    expect(sanitized.accessToken).toBe('[REDACTED]');
    expect(sanitized.refreshToken).toBe('[REDACTED]');
    expect(sanitized.authorization).toBe('[REDACTED]');
    expect(sanitized.cookie).toBe('[REDACTED]');
    expect(sanitized.STORAGE_SECRET_ACCESS_KEY).toBe('[REDACTED]');
    expect(sanitized.databaseUrl).toBe('[REDACTED]');
    expect(sanitized.file).toBe('[Buffer length=9]');
    expect(sanitized.nested.message).not.toContain('user:pass');
    expect(sanitized.nested.header).toBe('Bearer [REDACTED]');
  });

  it('returns safe production 500 error responses without stack traces and includes requestId', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const jsonSpy = vi.fn();
      const statusSpy = vi.fn(() => ({ json: jsonSpy }));
      const req = { requestId: 'req-prod-err-1', method: 'GET', originalUrl: '/api/v1/test' };
      const res = { status: statusSpy };

      errorHandler(new Error('Internal PostgreSQL host 10.0.0.5 failed'), req, res, () => {});

      expect(statusSpy).toHaveBeenCalledWith(500);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        requestId: 'req-prod-err-1',
      });
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it('supports liveness and readiness probes including DB and storage failure states', async () => {
    const liveRes = await request(app).get('/health/live');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.status).toBe('alive');

    const readyRes = await request(app).get('/health/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.checks).toEqual({ database: 'ready', storage: 'ready' });

    const dbFailApp = createApp({
      checkDatabase: async () => {
        throw new Error('DB unreachable');
      },
    });
    const dbFail = await request(dbFailApp).get('/health/ready');
    expect(dbFail.status).toBe(503);
    expect(dbFail.body.checks.database).toBe('unavailable');
    expect(JSON.stringify(dbFail.body)).not.toContain('DB unreachable');

    const unreadyStorage = createStorageService({
      STORAGE_PROVIDER: 'r2',
      STORAGE_BUCKET: 'helper-kyc',
    });
    const unreadyApp = createApp({ storageService: unreadyStorage });
    const storageFail = await request(unreadyApp).get('/health/ready');
    expect(storageFail.status).toBe(503);
    expect(storageFail.body.checks).toEqual({
      database: 'ready',
      storage: 'not_configured',
    });
  });

  it('handles graceful shutdown once, disconnects DB, and enforces timeout', async () => {
    const exitSpy = vi.fn();
    const disconnectSpy = vi.fn().mockResolvedValue(undefined);
    const server = {
      close: vi.fn((cb) => cb()),
    };

    const shutdown = createShutdownHandler({
      server,
      disconnectDb: disconnectSpy,
      timeoutMs: 1000,
      onExit: exitSpy,
    });

    expect(shutdown('SIGTERM', 0)).toBe(true);
    expect(shutdown('SIGINT', 0)).toBe(false); // duplicate signal ignored

    await new Promise((r) => setTimeout(r, 10));
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(exitSpy).toHaveBeenCalledWith(0);

    // Timeout path
    vi.useFakeTimers();
    const timeoutExit = vi.fn();
    const hangingServer = { close: vi.fn() };
    const timeoutShutdown = createShutdownHandler({
      server: hangingServer,
      disconnectDb: vi.fn(),
      timeoutMs: 500,
      onExit: timeoutExit,
    });
    timeoutShutdown('SIGTERM', 0);
    vi.advanceTimersByTime(500);
    expect(timeoutExit).toHaveBeenCalledWith(1);
    vi.useRealTimers();
  });
});
