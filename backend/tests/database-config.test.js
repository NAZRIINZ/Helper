import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { parseEnv } from '../src/config/env.js';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

const BASE_PROD_ENV = {
  NODE_ENV: 'production',
  PORT: '5000',
  APP_NAME: 'THE HELPER',
  CORS_ORIGIN: 'https://thehelper.in',
  DATABASE_URL: 'postgresql://app_user:secret@db.example.com:5432/helpers?sslmode=require',
  JWT_ACCESS_SECRET: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8',
  JWT_REFRESH_SECRET: 'z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j3i2',
  OTP_PROVIDER: 'msg91',
};

describe('Phase 11 Stage 3: Database Production Readiness', () => {
  const app = createApp();

  it('rejects non-postgresql DATABASE_URL and dev default in production', () => {
    const badProtocol = parseEnv({
      ...BASE_PROD_ENV,
      DATABASE_URL: 'mysql://user:pass@localhost:3306/helpers',
    });
    expect(badProtocol.success).toBe(false);

    const devDefault = parseEnv({
      ...BASE_PROD_ENV,
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/the_helper?schema=public',
    });
    expect(devDefault.success).toBe(false);
  });

  it('accepts managed PostgreSQL SSL and pooled connection URLs in production', () => {
    const pooled = parseEnv({
      ...BASE_PROD_ENV,
      DATABASE_URL:
        'postgresql://app_user:secret@ep-cool-pooler.ap-south-1.aws.neon.tech:5432/helpers?sslmode=require&pgbouncer=true',
    });
    expect(pooled.success).toBe(true);
  });

  it('GET /health returns 200 when database is connected and 503 when unavailable', async () => {
    const okRes = await request(app).get('/health');
    expect(okRes.status).toBe(200);
    expect(okRes.body.database).toBe('connected');

    const spy = vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('DB down'));
    try {
      const failRes = await request(app).get('/health');
      expect(failRes.status).toBe(503);
      expect(failRes.body.success).toBe(false);
      expect(failRes.body.database).toBe('disconnected');
    } finally {
      spy.mockRestore();
    }
  });
});
