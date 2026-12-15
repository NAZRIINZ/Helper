import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 10 Stage 2: Demo Payment Integration', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let pilotTerritoryId = '';
  let customerToken = '';
  let customer2Token = '';
  let workerToken = '';
  let workerId = '';
  let serviceId = '';

  const createdCommissionIds = [];
  const createdPaymentIds = [];
  const createdBookingIds = [];
  const createdWorkerIds = [];
  const createdUserIds = [];
  const createdServiceIds = [];
  const createdCategoryIds = [];

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'admin@thehelper.in',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
    });
    superAdminToken = adminLogin.body.data.accessToken;

    const pilotLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'kumbalanghi@thehelper.in',
      password: process.env.SEED_FRANCHISE_PASSWORD || 'Franchise@1234',
    });
    pilotFranchiseToken = pilotLogin.body.data.accessToken;
    pilotFranchiseId = pilotLogin.body.data.user.franchiseId;
    pilotTerritoryId = pilotLogin.body.data.user.territoryId;

    const c1Otp = await request(app).post('/api/v1/auth/otp/request').send({
      phone: '9000000003',
      purpose: 'LOGIN',
    });
    const c1Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: '9000000003',
      otp: c1Otp.body.data.devOtp,
      purpose: 'LOGIN',
    });
    customerToken = c1Verify.body.data.accessToken;

    const c2Otp = await request(app).post('/api/v1/auth/otp/request').send({
      phone: `9247${runTag}`,
      purpose: 'REGISTER',
    });
    const c2Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: `9247${runTag}`,
      otp: c2Otp.body.data.devOtp,
      purpose: 'REGISTER',
      fullName: `Demo Pay Cust2 ${runTag}`,
      role: 'CUSTOMER',
    });
    customer2Token = c2Verify.body.data.accessToken;
    createdUserIds.push(c2Verify.body.data.user.id);

    const catRes = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ slug: `demo-cat-${runTag}`, name: `Demo Cat ${runTag}` });
    createdCategoryIds.push(catRes.body.data.id);

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: catRes.body.data.id,
        slug: `demo-svc-${runTag}`,
        name: `Demo Svc ${runTag}`,
        basePrice: 800,
      });
    serviceId = svcRes.body.data.id;
    createdServiceIds.push(serviceId);

    const wPhone = `9246${runTag}`;
    const wRes = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        franchiseId: pilotFranchiseId,
        user: { phone: wPhone, fullName: `Demo Worker ${runTag}` },
      });
    workerId = wRes.body.data.id;
    createdWorkerIds.push(workerId);
    createdUserIds.push(wRes.body.data.userId);

    await request(app)
      .patch(`/api/v1/workers/${workerId}/status`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ verificationStatus: 'APPROVED', isActive: true });

    await request(app)
      .post(`/api/v1/workers/${workerId}/services`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ serviceId });

    const wOtp = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: wPhone, purpose: 'LOGIN' });
    const wVerify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: wPhone,
      otp: wOtp.body.data.devOtp,
      purpose: 'LOGIN',
    });
    workerToken = wVerify.body.data.accessToken;
  });

  afterAll(async () => {
    if (createdCommissionIds.length > 0) {
      await prisma.commissionTransaction.deleteMany({
        where: { id: { in: createdCommissionIds } },
      });
    }
    if (createdPaymentIds.length > 0) {
      await prisma.payment.deleteMany({
        where: { id: { in: createdPaymentIds } },
      });
    }
    if (createdBookingIds.length > 0) {
      await prisma.bookingStatusHistory.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.bookingAssignment.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    if (createdWorkerIds.length > 0) {
      await prisma.workerService.deleteMany({
        where: { workerId: { in: createdWorkerIds } },
      });
      await prisma.worker.deleteMany({
        where: { id: { in: createdWorkerIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.refreshToken.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.customer.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (createdServiceIds.length > 0) {
      await prisma.service.deleteMany({
        where: { id: { in: createdServiceIds } },
      });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.serviceCategory.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('handles demo payment initiation, failure/retry, capture, commission, and security checks', async () => {
    // 1. Create booking (PENDING)
    const bRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId,
        territoryId: pilotTerritoryId,
        scheduledStart: '2026-12-22T10:00:00.000Z',
        scheduledEnd: '2026-12-22T11:00:00.000Z',
        serviceAddress: 'Demo House, Kumbalanghi',
      });
    const bookingId = bRes.body.data.id;
    createdBookingIds.push(bookingId);

    // 2. Non-existent booking -> 404
    const notFoundRes = await request(app)
      .post('/api/v1/finance/payments/demo/initiate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId: '00000000-0000-4000-8000-000000000000', demoChannel: 'UPI_DEMO' });
    expect(notFoundRes.status).toBe(404);

    // 3. Incorrect booking state (PENDING) -> 400
    const pendingRes = await request(app)
      .post('/api/v1/finance/payments/demo/initiate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, demoChannel: 'UPI_DEMO' });
    expect(pendingRes.status).toBe(400);

    // Complete booking
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/assign`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId });
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/assignment/respond`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ action: 'ACCEPT' });
    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ status: 'IN_PROGRESS' });
    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ status: 'COMPLETED', finalAmount: 800 });

    // 4. Unauthorized customer2 and worker cannot initiate
    const cust2Init = await request(app)
      .post('/api/v1/finance/payments/demo/initiate')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ bookingId, demoChannel: 'UPI_DEMO' });
    expect(cust2Init.status).toBe(403);

    const workerInit = await request(app)
      .post('/api/v1/finance/payments/demo/initiate')
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ bookingId, demoChannel: 'UPI_DEMO' });
    expect(workerInit.status).toBe(403);

    // 5. Initiate demo payment -> simulates FAIL first
    const initFail = await request(app)
      .post('/api/v1/finance/payments/demo/initiate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, demoChannel: 'CARD_DEMO' });
    expect(initFail.status).toBe(201);
    const paymentId = initFail.body.data.id;
    createdPaymentIds.push(paymentId);
    expect(initFail.body.data.gatewayOrderId).toMatch(/^DEMO-ORD-/);
    expect(Number(initFail.body.data.grossAmount)).toBe(800);

    const failConfirm = await request(app)
      .post('/api/v1/finance/payments/demo/confirm')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentId, outcome: 'FAIL' });
    expect(failConfirm.status).toBe(200);
    expect(failConfirm.body.data.payment.status).toBe('FAILED');
    expect(failConfirm.body.data.commission).toBeNull();

    // 6. Retry after failure -> confirm SUCCESS -> CAPTURED + Commission
    const retryInit = await request(app)
      .post('/api/v1/finance/payments/demo/initiate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, demoChannel: 'UPI_DEMO' });
    expect(retryInit.status).toBe(201);

    // Customer 2 cannot confirm Customer 1's payment
    const cust2Confirm = await request(app)
      .post('/api/v1/finance/payments/demo/confirm')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ paymentId, outcome: 'SUCCESS' });
    expect(cust2Confirm.status).toBe(403);

    const successConfirm = await request(app)
      .post('/api/v1/finance/payments/demo/confirm')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentId, outcome: 'SUCCESS' });
    expect(successConfirm.status).toBe(200);
    expect(successConfirm.body.data.payment.status).toBe('CAPTURED');
    expect(successConfirm.body.data.payment.gatewayPaymentId).toMatch(/^DEMO-PAY-/);
    expect(successConfirm.body.data.commission).toBeTruthy();
    createdCommissionIds.push(successConfirm.body.data.commission.id);
    expect(Number(successConfirm.body.data.commission.workerEarning)).toBe(600);
    expect(Number(successConfirm.body.data.commission.franchiseEarning)).toBe(120);
    expect(Number(successConfirm.body.data.commission.platformEarning)).toBe(80);

    // 7. Duplicate payment & duplicate confirm prevented
    const dupInit = await request(app)
      .post('/api/v1/finance/payments/demo/initiate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, demoChannel: 'UPI_DEMO' });
    expect(dupInit.status).toBe(409);

    const dupConfirm = await request(app)
      .post('/api/v1/finance/payments/demo/confirm')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ paymentId, outcome: 'SUCCESS' });
    expect(dupConfirm.status).toBe(409);
  });
});
