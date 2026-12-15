import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 6: Payments, Commissions & Franchise Settlements', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let pilotTerritoryId = '';
  let customerToken = '';
  let customer2Token = '';
  let worker1Id = '';
  let worker1Token = '';
  let serviceId = '';

  const createdPayoutIds = [];
  const createdSettlementIds = [];
  const createdCommissionIds = [];
  const createdPaymentIds = [];
  const createdBookingIds = [];
  const createdWorkerIds = [];
  const createdUserIds = [];
  const createdServiceIds = [];
  const createdCategoryIds = [];
  const createdConfigIds = [];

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
      phone: `9447${runTag}`,
      purpose: 'REGISTER',
    });
    const c2Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: `9447${runTag}`,
      otp: c2Otp.body.data.devOtp,
      purpose: 'REGISTER',
      fullName: `Finance Cust2 ${runTag}`,
      role: 'CUSTOMER',
    });
    customer2Token = c2Verify.body.data.accessToken;
    createdUserIds.push(c2Verify.body.data.user.id);

    const catRes = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ slug: `fin-cat-${runTag}`, name: `Finance Cat ${runTag}` });
    createdCategoryIds.push(catRes.body.data.id);

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: catRes.body.data.id,
        slug: `fin-svc-${runTag}`,
        name: `Finance Svc ${runTag}`,
        basePrice: 800,
        estimatedMins: 60,
      });
    serviceId = svcRes.body.data.id;
    createdServiceIds.push(serviceId);

    const wPhone = `9446${runTag}`;
    const wRes = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        franchiseId: pilotFranchiseId,
        user: { phone: wPhone, fullName: `Finance Worker ${runTag}` },
        experienceYears: 4,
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
    if (createdConfigIds.length > 0) {
      await prisma.commissionConfig.deleteMany({
        where: { id: { in: createdConfigIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('handles full payment, Decimal commission, settlement, payout & isolation workflows', async () => {
    // 1. Create booking & complete it
    const bRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId,
        territoryId: pilotTerritoryId,
        scheduledStart: '2026-12-16T09:00:00.000Z',
        scheduledEnd: '2026-12-16T10:00:00.000Z',
        serviceAddress: 'House 88, Kumbalanghi',
      });
    expect(bRes.status).toBe(201);
    const bookingId = bRes.body.data.id;
    createdBookingIds.push(bookingId);

    // Payment before completion rejected
    const earlyPay = await request(app)
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, method: 'CASH', grossAmount: 800 });
    expect(earlyPay.status).toBe(400);

    // Assign -> Accept -> On the way -> In progress -> Completed (800.00)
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
      .send({ status: 'ON_THE_WAY' });
    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ status: 'IN_PROGRESS' });
    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ status: 'COMPLETED', finalAmount: 800 });

    // 2. Mismatched amount rejected
    const badAmt = await request(app)
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ bookingId, method: 'CASH', grossAmount: 500, markCaptured: true });
    expect(badAmt.status).toBe(400);

    // 3. Online Razorpay without verified signature cannot be marked CAPTURED
    const fakeGateway = await request(app)
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, method: 'ONLINE_RAZORPAY', grossAmount: 800, markCaptured: true });
    expect(fakeGateway.status).toBe(400);

    // 4. Record CASH payment as CAPTURED by Franchise Admin
    const payRes = await request(app)
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ bookingId, method: 'CASH', grossAmount: 800, markCaptured: true });
    expect(payRes.status).toBe(201);
    const paymentId = payRes.body.data.id;
    createdPaymentIds.push(paymentId);
    expect(payRes.body.data.status).toBe('CAPTURED');

    // Duplicate payment rejected
    const dupPay = await request(app)
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ bookingId, method: 'CASH', grossAmount: 800, markCaptured: true });
    expect(dupPay.status).toBe(409);

    // Customer 2 cannot view Customer 1's payment
    const crossCustPay = await request(app)
      .get(`/api/v1/finance/payments/${paymentId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(crossCustPay.status).toBe(403);

    // 5. Commission Config validation (must sum to 100)
    const badCfg = await request(app)
      .post('/api/v1/finance/commissions/config')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: `Bad Config ${runTag}`,
        workerPercent: 80,
        franchisePercent: 15,
        platformPercent: 10,
      });
    expect(badCfg.status).toBe(400);

    // 6. Calculate commission for ₹800 booking (75/15/10 -> 600 / 120 / 80)
    const commRes = await request(app)
      .post('/api/v1/finance/commissions/calculate')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ bookingId });
    expect(commRes.status).toBe(201);
    createdCommissionIds.push(commRes.body.data.id);
    expect(Number(commRes.body.data.workerEarning)).toBe(600);
    expect(Number(commRes.body.data.franchiseEarning)).toBe(120);
    expect(Number(commRes.body.data.platformEarning)).toBe(80);

    // Duplicate commission rejected
    const dupComm = await request(app)
      .post('/api/v1/finance/commissions/calculate')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ bookingId });
    expect(dupComm.status).toBe(409);

    // 7. Create Franchise Settlement & prevent duplicate settlement
    const periodStart = new Date(Date.now() - 3600 * 1000).toISOString();
    const periodEnd = new Date(Date.now() + 3600 * 1000).toISOString();
    const settleRes = await request(app)
      .post('/api/v1/finance/settlements')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ franchiseId: pilotFranchiseId, periodStart, periodEnd });
    expect(settleRes.status).toBe(201);
    createdSettlementIds.push(settleRes.body.data.id);
    expect(Number(settleRes.body.data.totalEarned)).toBe(120);

    const dupSettle = await request(app)
      .post('/api/v1/finance/settlements')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ franchiseId: pilotFranchiseId, periodStart, periodEnd });
    expect(dupSettle.status).toBe(400);

    // Approve and settle
    await request(app)
      .patch(`/api/v1/finance/settlements/${settleRes.body.data.id}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'APPROVED' });
    const settledRes = await request(app)
      .patch(`/api/v1/finance/settlements/${settleRes.body.data.id}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'SETTLED', referenceNo: `NEFT-${runTag}` });
    expect(settledRes.status).toBe(200);
    expect(settledRes.body.data.status).toBe('SETTLED');

    // 8. Create Worker Payout & prevent duplicate payout
    const payoutRes = await request(app)
      .post('/api/v1/finance/payouts')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId: worker1Id, note: 'Weekly payout' });
    expect(payoutRes.status).toBe(201);
    createdPayoutIds.push(payoutRes.body.data.id);
    expect(Number(payoutRes.body.data.amount)).toBe(600);

    const dupPayout = await request(app)
      .post('/api/v1/finance/payouts')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId: worker1Id });
    expect(dupPayout.status).toBe(400);

    // Worker can view own payout, cannot mark it PAID
    const workerGetPayout = await request(app)
      .get(`/api/v1/finance/payouts/${payoutRes.body.data.id}`)
      .set('Authorization', `Bearer ${worker1Token}`);
    expect(workerGetPayout.status).toBe(200);

    const workerPaidFail = await request(app)
      .patch(`/api/v1/finance/payouts/${payoutRes.body.data.id}/status`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ status: 'PAID' });
    expect(workerPaidFail.status).toBe(403);

    const markPaid = await request(app)
      .patch(`/api/v1/finance/payouts/${payoutRes.body.data.id}/status`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ status: 'PAID', referenceNo: `UPI-${runTag}` });
    expect(markPaid.status).toBe(200);
    expect(markPaid.body.data.status).toBe('PAID');
  });
});
