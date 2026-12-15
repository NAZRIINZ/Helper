import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 9: Full System End-to-End Integration', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let franchiseAdminToken = '';
  let franchiseStaffToken = '';
  let franchiseId = '';
  let territoryId = '';
  let wardId = '';
  let customerToken = '';
  let customer2Token = '';
  let workerToken = '';
  let workerId = '';
  let serviceId = '';

  const createdCommissionIds = [];
  const createdPayoutIds = [];
  const createdSettlementIds = [];
  const createdPaymentIds = [];
  const createdBookingIds = [];
  const createdWorkerIds = [];
  const createdFranchiseIds = [];
  const createdTerritoryIds = [];
  const createdLocalBodyIds = [];
  const createdServiceIds = [];
  const createdCategoryIds = [];
  const createdUserIds = [];

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'admin@thehelper.in',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
    });
    expect(adminLogin.status).toBe(200);
    superAdminToken = adminLogin.body.data.accessToken;

    // Create isolated LocalBody -> Ward -> Territory -> Franchise + Staff
    const dRes = await request(app).get('/api/v1/territories/districts?limit=20');
    const ekmId = dRes.body.data.find((d) => d.code === 'KL-07').id;

    const lbRes = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        districtId: ekmId,
        type: 'GRAMA_PANCHAYAT',
        code: `E2E-GP-${runTag}`,
        name: `E2E Panchayat ${runTag}`,
        totalWards: 2,
      });
    createdLocalBodyIds.push(lbRes.body.data.id);

    const wRes = await request(app).get(
      `/api/v1/territories/local-bodies/${lbRes.body.data.id}/wards`
    );
    wardId = wRes.body.data[0].id;

    const tRes = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `E2E-T-${runTag}`,
        name: `E2E Territory ${runTag}`,
        localBodyId: lbRes.body.data.id,
      });
    territoryId = tRes.body.data.id;
    createdTerritoryIds.push(territoryId);

    const fRes = await request(app)
      .post('/api/v1/franchises')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseCode: `E2E-FR-${runTag}`,
        businessName: `E2E Hub ${runTag}`,
        territoryId,
        owner: {
          phone: `9188${runTag}`,
          fullName: `E2E Owner ${runTag}`,
          email: `e2e.owner.${runTag}@thehelper.test`,
          password: 'OwnerPass@123',
        },
        contactPhone: `9188${runTag}`,
        officeAddress: 'E2E Hub Road, Kochi',
        status: 'APPROVED',
      });
    franchiseId = fRes.body.data.id;
    createdFranchiseIds.push(franchiseId);
    createdUserIds.push(fRes.body.data.ownerUserId);

    const fLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: `e2e.owner.${runTag}@thehelper.test`,
      password: 'OwnerPass@123',
    });
    franchiseAdminToken = fLogin.body.data.accessToken;

    // Add Franchise Staff
    const staffRes = await request(app)
      .post(`/api/v1/franchises/${franchiseId}/staff`)
      .set('Authorization', `Bearer ${franchiseAdminToken}`)
      .send({
        user: {
          phone: `9187${runTag}`,
          fullName: `E2E Staff ${runTag}`,
          email: `e2e.staff.${runTag}@thehelper.test`,
          password: 'StaffPass@123',
        },
        designation: 'Operator',
      });
    createdUserIds.push(staffRes.body.data.userId);

    const staffLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: `e2e.staff.${runTag}@thehelper.test`,
      password: 'StaffPass@123',
    });
    franchiseStaffToken = staffLogin.body.data.accessToken;

    // Create Service Category & Service (₹800)
    const catRes = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ slug: `e2e-cat-${runTag}`, name: `E2E Cat ${runTag}` });
    createdCategoryIds.push(catRes.body.data.id);

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: catRes.body.data.id,
        slug: `e2e-svc-${runTag}`,
        name: `E2E Plumbing ${runTag}`,
        basePrice: 800,
        estimatedMins: 60,
      });
    serviceId = svcRes.body.data.id;
    createdServiceIds.push(serviceId);

    // Register & approve Worker
    const wPhone = `9186${runTag}`;
    const wrkRes = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${franchiseAdminToken}`)
      .send({
        user: { phone: wPhone, fullName: `E2E Worker ${runTag}` },
        experienceYears: 5,
      });
    workerId = wrkRes.body.data.id;
    createdWorkerIds.push(workerId);
    createdUserIds.push(wrkRes.body.data.userId);

    await request(app)
      .patch(`/api/v1/workers/${workerId}/status`)
      .set('Authorization', `Bearer ${franchiseAdminToken}`)
      .send({ verificationStatus: 'APPROVED', isActive: true });

    await request(app)
      .post(`/api/v1/workers/${workerId}/services`)
      .set('Authorization', `Bearer ${franchiseAdminToken}`)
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

    // Register 2 Customers via OTP
    const c1Otp = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: `9185${runTag}`, purpose: 'REGISTER' });
    const c1Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: `9185${runTag}`,
      otp: c1Otp.body.data.devOtp,
      purpose: 'REGISTER',
      fullName: `E2E Customer 1 ${runTag}`,
      role: 'CUSTOMER',
    });
    customerToken = c1Verify.body.data.accessToken;
    createdUserIds.push(c1Verify.body.data.user.id);

    const c2Otp = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: `9184${runTag}`, purpose: 'REGISTER' });
    const c2Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: `9184${runTag}`,
      otp: c2Otp.body.data.devOtp,
      purpose: 'REGISTER',
      fullName: `E2E Customer 2 ${runTag}`,
      role: 'CUSTOMER',
    });
    customer2Token = c2Verify.body.data.accessToken;
    createdUserIds.push(c2Verify.body.data.user.id);
  });

  afterAll(async () => {
    if (createdCommissionIds.length > 0) {
      await prisma.commissionTransaction.deleteMany({
        where: { id: { in: createdCommissionIds } },
      });
    }
    if (createdPayoutIds.length > 0) {
      await prisma.workerPayout.deleteMany({
        where: { id: { in: createdPayoutIds } },
      });
    }
    if (createdSettlementIds.length > 0) {
      await prisma.franchiseSettlement.deleteMany({
        where: { id: { in: createdSettlementIds } },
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
    if (createdFranchiseIds.length > 0) {
      await prisma.franchiseStaff.deleteMany({
        where: { franchiseId: { in: createdFranchiseIds } },
      });
      await prisma.franchise.deleteMany({
        where: { id: { in: createdFranchiseIds } },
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
    if (createdTerritoryIds.length > 0) {
      await prisma.ward.updateMany({
        where: { territoryId: { in: createdTerritoryIds } },
        data: { territoryId: null },
      });
      await prisma.territory.deleteMany({
        where: { id: { in: createdTerritoryIds } },
      });
    }
    if (createdLocalBodyIds.length > 0) {
      await prisma.localBody.deleteMany({
        where: { id: { in: createdLocalBodyIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('executes complete Customer -> Franchise -> Worker -> Customer -> Finance lifecycle with RBAC', async () => {
    // Stage 2: Cross-role RBAC checks
    expect(
      (await request(app).get('/api/v1/dashboard/super-admin').set('Authorization', `Bearer ${franchiseStaffToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/dashboard/franchise').set('Authorization', `Bearer ${workerToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/dashboard/worker').set('Authorization', `Bearer ${customerToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/dashboard/customer').set('Authorization', `Bearer ${workerToken}`)).status
    ).toBe(403);

    // Stage 3 Step 1: Customer creates booking
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId,
        territoryId,
        wardId,
        scheduledStart: '2026-12-21T10:00:00.000Z',
        scheduledEnd: '2026-12-21T11:00:00.000Z',
        serviceAddress: 'E2E House, Ward 1',
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.id;
    createdBookingIds.push(bookingId);

    // Customer 2 cannot read Customer 1's booking
    expect(
      (await request(app).get(`/api/v1/bookings/${bookingId}`).set('Authorization', `Bearer ${customer2Token}`)).status
    ).toBe(403);

    // Stage 3 Step 2: Franchise Staff views & assigns Worker
    const eligRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/eligible-workers`)
      .set('Authorization', `Bearer ${franchiseStaffToken}`);
    expect(eligRes.status).toBe(200);
    expect(eligRes.body.data.some((w) => w.id === workerId)).toBe(true);

    const assignRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/assign`)
      .set('Authorization', `Bearer ${franchiseStaffToken}`)
      .send({ workerId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.status).toBe('ASSIGNED');

    // Stage 3 Step 3 & 4: Worker accepts -> ON_THE_WAY -> IN_PROGRESS -> COMPLETED
    expect(
      (
        await request(app)
          .post(`/api/v1/bookings/${bookingId}/assignment/respond`)
          .set('Authorization', `Bearer ${workerToken}`)
          .send({ action: 'ACCEPT' })
      ).status
    ).toBe(200);

    for (const status of ['ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED']) {
      const pRes = await request(app)
        .patch(`/api/v1/bookings/${bookingId}/progress`)
        .set('Authorization', `Bearer ${workerToken}`)
        .send({ status, ...(status === 'COMPLETED' ? { finalAmount: 800 } : {}) });
      expect(pRes.status).toBe(200);
      expect(pRes.body.data.status).toBe(status);
    }

    // Stage 3 Step 5: Customer verifies completion & history
    const custDetail = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custDetail.status).toBe(200);
    expect(custDetail.body.data.status).toBe('COMPLETED');
    expect(Number(custDetail.body.data.finalAmount)).toBe(800);
    expect(custDetail.body.data.statusHistory.length).toBeGreaterThanOrEqual(6);

    // Stage 4: Finance Workflow (Payment -> Commission -> Settlement -> Payout)
    const payRes = await request(app)
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${franchiseAdminToken}`)
      .send({ bookingId, method: 'CASH', grossAmount: 800, markCaptured: true });
    expect(payRes.status).toBe(201);
    createdPaymentIds.push(payRes.body.data.id);

    const commRes = await request(app)
      .post('/api/v1/finance/commissions/calculate')
      .set('Authorization', `Bearer ${franchiseAdminToken}`)
      .send({ bookingId });
    expect(commRes.status).toBe(201);
    createdCommissionIds.push(commRes.body.data.id);
    expect(Number(commRes.body.data.workerEarning)).toBe(600);
    expect(Number(commRes.body.data.franchiseEarning)).toBe(120);
    expect(Number(commRes.body.data.platformEarning)).toBe(80);

    const settleRes = await request(app)
      .post('/api/v1/finance/settlements')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseId,
        periodStart: new Date(Date.now() - 3600 * 1000).toISOString(),
        periodEnd: new Date(Date.now() + 3600 * 1000).toISOString(),
      });
    expect(settleRes.status).toBe(201);
    createdSettlementIds.push(settleRes.body.data.id);
    expect(Number(settleRes.body.data.totalEarned)).toBe(120);

    const payoutRes = await request(app)
      .post('/api/v1/finance/payouts')
      .set('Authorization', `Bearer ${franchiseAdminToken}`)
      .send({ workerId });
    expect(payoutRes.status).toBe(201);
    createdPayoutIds.push(payoutRes.body.data.id);
    expect(Number(payoutRes.body.data.amount)).toBe(600);
  });
});
