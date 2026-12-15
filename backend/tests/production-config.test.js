import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { env, parseEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import * as financeService from '../src/modules/finance/finance.service.js';

const VALID_PROD_ENV = {
  NODE_ENV: 'production',
  PORT: '5000',
  APP_NAME: 'THE HELPER',
  CORS_ORIGIN: 'https://thehelper.in,https://admin.thehelper.in',
  DATABASE_URL: 'postgresql://prod_user:strong_pass@db.example.com:5432/helpers?sslmode=require',
  JWT_ACCESS_SECRET: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8',
  JWT_REFRESH_SECRET: 'z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j3i2',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  OTP_PROVIDER: 'msg91',
  OTP_EXPIRY_MINUTES: '5',
  OTP_LENGTH: '6',
  LOCAL_UPLOAD_DIR: '/var/data/uploads',
};

describe('Phase 11 Stage 2: Production Configuration & Security Hardening', () => {
  const app = createApp();

  it('rejects OTP_PROVIDER=mock when NODE_ENV=production', () => {
    const res = parseEnv({ ...VALID_PROD_ENV, OTP_PROVIDER: 'mock' });
    expect(res.success).toBe(false);
    expect(res.error.flatten().fieldErrors.OTP_PROVIDER).toBeDefined();
  });

  it('accepts valid production configuration with msg91/twilio OTP provider', () => {
    const res = parseEnv(VALID_PROD_ENV);
    expect(res.success).toBe(true);
  });

  it('keeps mock OTP valid in development mode', () => {
    const res = parseEnv({ NODE_ENV: 'development', OTP_PROVIDER: 'mock' });
    expect(res.success).toBe(true);
  });

  it('rejects missing or dev-default secrets and wildcard CORS in production', () => {
    const missingSecrets = parseEnv({
      NODE_ENV: 'production',
      OTP_PROVIDER: 'msg91',
      CORS_ORIGIN: 'https://thehelper.in',
      DATABASE_URL: VALID_PROD_ENV.DATABASE_URL,
    });
    expect(missingSecrets.success).toBe(false);

    const sameSecrets = parseEnv({
      ...VALID_PROD_ENV,
      JWT_REFRESH_SECRET: VALID_PROD_ENV.JWT_ACCESS_SECRET,
    });
    expect(sameSecrets.success).toBe(false);

    const wildcardCors = parseEnv({
      ...VALID_PROD_ENV,
      CORS_ORIGIN: '*',
    });
    expect(wildcardCors.success).toBe(false);
    expect(wildcardCors.error.flatten().fieldErrors.CORS_ORIGIN).toBeDefined();
  });

  it('blocks demo payment initiate and confirm routes & service calls in production', async () => {
    const originalEnv = env.NODE_ENV;
    const originalProcEnv = process.env.NODE_ENV;
    env.NODE_ENV = 'production';
    process.env.NODE_ENV = 'production';
    try {
      const initRes = await request(app)
        .post('/api/v1/finance/payments/demo/initiate')
        .send({ bookingId: '00000000-0000-4000-8000-000000000000', demoChannel: 'UPI_DEMO' });
      expect(initRes.status).toBe(403);
      expect(initRes.body.code).toBe('DEMO_PAYMENTS_DISABLED');

      const confirmRes = await request(app)
        .post('/api/v1/finance/payments/demo/confirm')
        .send({ paymentId: '00000000-0000-4000-8000-000000000000', outcome: 'SUCCESS' });
      expect(confirmRes.status).toBe(403);
      expect(confirmRes.body.code).toBe('DEMO_PAYMENTS_DISABLED');

      await expect(
        financeService.initiateDemoPayment(
          { bookingId: '00000000-0000-4000-8000-000000000000', demoChannel: 'UPI_DEMO' },
          { id: 'u1', role: 'CUSTOMER' }
        )
      ).rejects.toMatchObject({ statusCode: 403, code: 'DEMO_PAYMENTS_DISABLED' });

      await expect(
        financeService.confirmDemoPayment(
          { paymentId: '00000000-0000-4000-8000-000000000000', outcome: 'SUCCESS' },
          { id: 'u1', role: 'CUSTOMER' }
        )
      ).rejects.toMatchObject({ statusCode: 403, code: 'DEMO_PAYMENTS_DISABLED' });
    } finally {
      env.NODE_ENV = originalEnv;
      process.env.NODE_ENV = originalProcEnv;
    }
  });

  it('verifies frontend API client uses VITE_API_BASE_URL with no localhost or secrets', () => {
    const clientPath = path.resolve(process.cwd(), '../web/src/api/client.js');
    const source = fs.readFileSync(clientPath, 'utf8');
    expect(source).toContain('import.meta.env.VITE_API_BASE_URL');
    expect(source).not.toMatch(/localhost|127\.0\.0\.1|JWT_|RAZORPAY_KEY_SECRET/);
  });
});
