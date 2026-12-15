import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 7: Role-Based Dashboards & Analytics API', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let pilotTerritoryId = '';
  let customerToken = '';
  let freshCustomerToken = '';
  let worker1Id = '';
  let worker1Token = '';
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

    // Fresh customer with 0 bookings for empty-result check
    const c2Otp = await request(app).post('/api/v1/auth/otp/request').send({
      phone: `9349${runTag}`,
      purpose: 'REGISTER',
    });
    const c2Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: `9349${runTag}`,
      otp: c2Otp.body.data.devOtp,
      purpose: 'REGISTER',
      fullName: `Empty Dash Cust ${runTag}`,
      role: 'CUSTOMER',
    });
    freshCustomerToken = c2Verify.body.data.accessToken;
    createdUserIds.push(c2Verify.body.data.user.id);

    const catRes = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ slug: `dash-cat-${runTag}`, name: `Dash Cat ${runTag}` });
    createdCategoryIds.push(catRes.body.data.id);

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: catRes.body.data.id,
        slug: `dash-svc-${runTag}`,
        name: `Dash Svc ${runTag}`,
        basePrice: 800,
      });
    serviceId = svcRes.body.data.id;
    createdServiceIds.push(serviceId);

    const wPhone = `9348${runTag}`;
    const wRes = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        franchiseId: pilotFranchiseId,
        user: { phone: wPhone, fullName: `Dash Worker ${runTag}` },
        experienceYears: 5,
      });
    worker1Id = wRes.body.data.id;
    createdWorkerIds.push(worker1Id);
    createdUserIds.push(wRes.body.data.userId);

    await request(app)
      .patch(`/api/v1/workers/${worker1Id}/status`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ verificationStatus: 'APPROVED', isActive: true });

    await request(app)
      .post(`/api/v1/workers/${worker1Id}/services`)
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
    worker1Token = wVerify.body.data.accessToken;

    // Create 1 completed + paid + commissioned booking (₹800 -> ₹600/₹120/₹80)
    const bRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId,
        territoryId: pilotTerritoryId,
        scheduledStart: '2026-12-18T10:00:00.000Z',
        scheduledEnd: '2026-12-18T11:00:00.000Z',
        serviceAddress: 'Dash House, Kumbalanghi',
      });
    const bookingId = bRes.body.data.id;
    createdBookingIds.push(bookingId);

    await request(app)
      .post(`/api/v1/bookings/${bookingId}/assign`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId: worker1Id });
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/assignment/respond`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ action: 'ACCEPT' });
    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ status: 'IN_PROGRESS' });
    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ status: 'COMPLETED', finalAmount: 800 });

    const payRes = await request(app)
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ bookingId, method: 'CASH', grossAmount: 800, markCaptured: true });
    createdPaymentIds.push(payRes.body.data.id);

    const commRes = await request(app)
      .post('/api/v1/finance/commissions/calculate')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ bookingId });
    createdCommissionIds.push(commRes.body.data.id);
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

  it('enforces role access and returns accurate Super Admin, Franchise, Worker, and Customer dashboards', async () => {
    // 1. Role access checks
    const custOnAdmin = await request(app)
      .get('/api/v1/dashboard/super-admin')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custOnAdmin.status).toBe(403);

    const workerOnFranchise = await request(app)
      .get('/api/v1/dashboard/franchise')
      .set('Authorization', `Bearer ${worker1Token}`);
    expect(workerOnFranchise.status).toBe(403);

    // 2. Super Admin Dashboard
    const adminDash = await request(app)
      .get('/api/v1/dashboard/super-admin?page=1&limit=5')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.overview.totalFranchises).toBeGreaterThanOrEqual(1);
    expect(adminDash.body.data.overview.totalTerritories).toBeGreaterThanOrEqual(1);
    expect(Number(adminDash.body.data.finance.totalCapturedPaymentAmount)).toBe(800);
    expect(Number(adminDash.body.data.finance.platformCommission)).toBe(80);
    expect(Number(adminDash.body.data.finance.franchiseCommission)).toBe(120);
    expect(Number(adminDash.body.data.finance.workerCommission)).toBe(600);
    expect(adminDash.body.data.pagination.limit).toBe(5);

    // 3. Franchise Dashboard (scoped to pilotFranchiseId)
    const frDash = await request(app)
      .get('/api/v1/dashboard/franchise')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(frDash.status).toBe(200);
    expect(frDash.body.data.franchiseId).toBe(pilotFranchiseId);
    expect(frDash.body.data.bookings.completed).toBeGreaterThanOrEqual(1);
    expect(Number(frDash.body.data.finance.franchiseCommissionEarned)).toBe(120);

    // 4. Worker Dashboard (own jobs & earnings)
    const wDash = await request(app)
      .get('/api/v1/dashboard/worker')
      .set('Authorization', `Bearer ${worker1Token}`);
    expect(wDash.status).toBe(200);
    expect(wDash.body.data.workerId).toBe(worker1Id);
    expect(wDash.body.data.jobs.completed).toBe(1);
    expect(Number(wDash.body.data.earnings.totalEarnings)).toBe(600);

    // 5. Customer Dashboard (own bookings & payments)
    const cDash = await request(app)
      .get('/api/v1/dashboard/customer')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(cDash.status).toBe(200);
    expect(cDash.body.data.bookings.completed).toBeGreaterThanOrEqual(1);
    expect(Number(cDash.body.data.payments.totalCapturedAmount)).toBe(800);

    // 6. Empty dataset & future date filter check
    const emptyCustDash = await request(app)
      .get('/api/v1/dashboard/customer')
      .set('Authorization', `Bearer ${freshCustomerToken}`);
    expect(emptyCustDash.status).toBe(200);
    expect(emptyCustDash.body.data.bookings.total).toBe(0);
    expect(emptyCustDash.body.data.payments.totalCapturedAmount).toBe('0.00');

    const futureFilterDash = await request(app)
      .get('/api/v1/dashboard/super-admin?fromDate=2030-01-01T00:00:00.000Z')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(futureFilterDash.status).toBe(200);
    expect(futureFilterDash.body.data.bookings.total).toBe(0);
    expect(futureFilterDash.body.data.finance.totalCapturedPaymentAmount).toBe('0.00');
  });
});
