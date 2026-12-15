import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { RoleName } from '@prisma/client';
import { createApp } from '../src/app.js';
import { requireRoles, requireTerritoryScope } from '../src/middleware/auth.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';
import { generateOtp, hashOtp } from '../src/utils/otp.js';

describe('Phase 1: Core API, Auth & RBAC (JavaScript)', () => {
  const app = createApp();

  it('GET /health returns 200 and service status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.service).toBe('the-helper-api');
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
  });

  it('rejects invalid phone number on OTP request with 400 validation error', async () => {
    const res = await request(app).post('/api/v1/auth/otp/request').send({
      phone: '12345',
      purpose: 'LOGIN',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unauthenticated access to GET /api/v1/auth/me', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('generates and hashes OTP deterministically', () => {
    const otp = generateOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
    expect(hashOtp(otp)).toBe(hashOtp(otp));
    expect(hashOtp(otp)).not.toBe(otp);
  });

  it('signs and verifies JWT access tokens with role and territory', () => {
    const token = signAccessToken({
      sub: 'user-123',
      role: RoleName.FRANCHISE_ADMIN,
      franchiseId: 'fr-1',
      territoryId: 'terr-1',
    });
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe('user-123');
    expect(decoded.role).toBe(RoleName.FRANCHISE_ADMIN);
    expect(decoded.territoryId).toBe('terr-1');
  });

  it('enforces role-based access control', () => {
    const middleware = requireRoles(RoleName.SUPER_ADMIN);
    const next = vi.fn();
    middleware(
      { user: { id: 'u1', role: RoleName.CUSTOMER, permissions: [] } },
      {},
      next
    );
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].statusCode).toBe(403);
  });

  it('enforces strict territory isolation for franchise users', async () => {
    const middleware = requireTerritoryScope(() => 'territory-B');
    const next = vi.fn();
    await middleware(
      {
        user: {
          id: 'u2',
          role: RoleName.FRANCHISE_ADMIN,
          territoryId: 'territory-A',
          permissions: [],
        },
      },
      {},
      next
    );
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].statusCode).toBe(403);
  });

  it('allows SUPER_ADMIN to bypass territory isolation', async () => {
    const middleware = requireTerritoryScope(() => 'territory-B');
    const next = vi.fn();
    await middleware(
      {
        user: {
          id: 'u0',
          role: RoleName.SUPER_ADMIN,
          territoryId: null,
          permissions: [],
        },
      },
      {},
      next
    );
    expect(next).toHaveBeenCalledWith();
  });
});
