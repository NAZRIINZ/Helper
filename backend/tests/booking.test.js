import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 5: Booking & Assignment Management', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let pilotTerritoryId = '';
  let customerToken = '';
  let customerUserId = '';
  let customer2Token = '';
  let serviceId = '';
  let inactiveServiceId = '';

  let worker1Id = '';
  let worker1Token = '';
  let worker2Id = '';
  let worker2Token = '';

  const createdBookingIds = [];
  const createdWorkerIds = [];
  const createdUserIds = [];
  const createdServiceIds = [];
  const createdCategoryIds = [];
  const createdFranchiseIds = [];
  const createdTerritoryIds = [];
  const createdLocalBodyIds = [];

  // Next Monday 10:00-11:00 UTC (always matches MONDAY 08:00-17:00 UTC)
  const slotStart = '2026-12-14T10:00:00.000Z';
  const slotEnd = '2026-12-14T11:00:00.000Z';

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

    // Customer 1 (seeded)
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
    customerUserId = c1Verify.body.data.user.id;

    // Customer 2 (isolated)
    const c2Otp = await request(app).post('/api/v1/auth/otp/request').send({
      phone: `9544${runTag}`,
      purpose: 'REGISTER',
    });
    const c2Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: `9544${runTag}`,
      otp: c2Otp.body.data.devOtp,
      purpose: 'REGISTER',
      fullName: `Booking Cust2 ${runTag}`,
      role: 'CUSTOMER',
    });
    customer2Token = c2Verify.body.data.accessToken;
    createdUserIds.push(c2Verify.body.data.user.id);

    // Active service & inactive service
    const catRes = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ slug: `bk-cat-${runTag}`, name: `Booking Cat ${runTag}` });
    createdCategoryIds.push(catRes.body.data.id);

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: catRes.body.data.id,
        slug: `bk-svc-${runTag}`,
        name: `Booking Svc ${runTag}`,
        basePrice: 600,
        estimatedMins: 60,
      });
    serviceId = svcRes.body.data.id;
    createdServiceIds.push(serviceId);

    const inactRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: catRes.body.data.id,
        slug: `bk-inact-${runTag}`,
        name: `Inactive Svc ${runTag}`,
        basePrice: 400,
      });
    inactiveServiceId = inactRes.body.data.id;
    createdServiceIds.push(inactiveServiceId);
    await request(app)
      .patch(`/api/v1/services/${inactiveServiceId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false });

    // Create 2 approved workers in pilot franchise with service & MONDAY 08:00-17:00 availability
    for (const idx of [1, 2]) {
      const phone = idx === 1 ? `9526${runTag}` : `9525${runTag}`;
      const wRes = await request(app)
        .post('/api/v1/workers')
        .set('Authorization', `Bearer ${pilotFranchiseToken}`)
        .send({
          franchiseId: pilotFranchiseId,
          user: { phone, fullName: `Booking Worker ${idx} ${runTag}` },
          experienceYears: 5,
        });
      const wId = wRes.body.data.id;
      const wUserId = wRes.body.data.userId;
      createdWorkerIds.push(wId);
      createdUserIds.push(wUserId);

      await request(app)
        .patch(`/api/v1/workers/${wId}/status`)
        .set('Authorization', `Bearer ${pilotFranchiseToken}`)
        .send({ verificationStatus: 'APPROVED', isActive: true });

      await request(app)
        .post(`/api/v1/workers/${wId}/services`)
        .set('Authorization', `Bearer ${pilotFranchiseToken}`)
        .send({ serviceId, customPrice: idx === 1 ? 650 : 600 });

      await request(app)
        .put(`/api/v1/workers/${wId}/availability`)
        .set('Authorization', `Bearer ${pilotFranchiseToken}`)
        .send({
          schedules: [
            { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '17:00', isEnabled: true },
          ],
        });

      const wOtp = await request(app)
        .post('/api/v1/auth/otp/request')
        .send({ phone, purpose: 'LOGIN' });
      const wVerify = await request(app).post('/api/v1/auth/otp/verify').send({
        phone,
        otp: wOtp.body.data.devOtp,
        purpose: 'LOGIN',
      });

      if (idx === 1) {
        worker1Id = wId;
        worker1Token = wVerify.body.data.accessToken;
      } else {
        worker2Id = wId;
        worker2Token = wVerify.body.data.accessToken;
      }
    }
  });

  afterAll(async () => {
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
      await prisma.workerAvailability.deleteMany({
        where: { workerId: { in: createdWorkerIds } },
      });
      await prisma.workerService.deleteMany({
        where: { workerId: { in: createdWorkerIds } },
      });
      await prisma.worker.deleteMany({
        where: { id: { in: createdWorkerIds } },
      });
    }
    if (createdFranchiseIds.length > 0) {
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

  it('validates service, ownership, eligibility, conflicts, assignment lifecycle, history & notifications', async () => {
    // 1. Inactive service rejected
    const badSvcBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId: inactiveServiceId,
        territoryId: pilotTerritoryId,
        scheduledStart: slotStart,
        scheduledEnd: slotEnd,
        serviceAddress: 'Kumbalanghi South',
      });
    expect(badSvcBooking.status).toBe(400);

    // 2. Create booking
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId,
        territoryId: pilotTerritoryId,
        scheduledStart: slotStart,
        scheduledEnd: slotEnd,
        serviceAddress: 'House 12, Kumbalanghi',
        requirementsNote: 'Bring ladder',
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.id;
    createdBookingIds.push(bookingId);
    expect(createRes.body.data.status).toBe('PENDING');
    expect(Number(createRes.body.data.quotedAmount)).toBe(600);

    // 3. Ownership restriction: Customer 2 cannot view Customer 1's booking
    const otherCustGet = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(otherCustGet.status).toBe(403);

    // 4. Eligible workers list
    const eligRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/eligible-workers`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(eligRes.status).toBe(200);
    expect(eligRes.body.data.some((w) => w.id === worker1Id)).toBe(true);

    // 5. Assign to Worker 1 -> Worker 1 rejects -> returns to PENDING
    const assign1 = await request(app)
      .post(`/api/v1/bookings/${bookingId}/assign`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId: worker1Id, note: 'First offer' });
    expect(assign1.status).toBe(200);
    expect(assign1.body.data.status).toBe('ASSIGNED');

    // Unassigned Worker 2 cannot respond or view
    const w2Forbidden = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${worker2Token}`);
    expect(w2Forbidden.status).toBe(403);

    const rejectRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/assignment/respond`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ action: 'REJECT', note: 'Unavailable' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('PENDING');

    // 6. Reassign to Worker 2 -> Worker 2 accepts
    const assign2 = await request(app)
      .post(`/api/v1/bookings/${bookingId}/assign`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId: worker2Id, note: 'Reassigned to Worker 2' });
    expect(assign2.status).toBe(200);

    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/assignment/respond`)
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ action: 'ACCEPT' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('ACCEPTED');

    // 7. Conflicting booking prevention for Worker 2 in the same slot
    const conflictBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId,
        territoryId: pilotTerritoryId,
        scheduledStart: slotStart,
        scheduledEnd: slotEnd,
        serviceAddress: 'House 99, Kumbalanghi',
      });
    expect(conflictBooking.status).toBe(201);
    const conflictId = conflictBooking.body.data.id;
    createdBookingIds.push(conflictId);

    const conflictAssign = await request(app)
      .post(`/api/v1/bookings/${conflictId}/assign`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId: worker2Id });
    expect(conflictAssign.status).toBe(409);

    // Customer cancels the 2nd booking
    const cancelRes = await request(app)
      .post(`/api/v1/bookings/${conflictId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Changed schedule' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');

    // 8. Invalid status transition rejected (ACCEPTED -> COMPLETED directly)
    const invalidJump = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ status: 'COMPLETED' });
    expect(invalidJump.status).toBe(400);

    // 9. Valid progress: ON_THE_WAY -> IN_PROGRESS -> COMPLETED
    const p1 = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ status: 'ON_THE_WAY' });
    expect(p1.status).toBe(200);

    const p2 = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ status: 'IN_PROGRESS' });
    expect(p2.status).toBe(200);

    const p3 = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/progress`)
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ status: 'COMPLETED', finalAmount: 650 });
    expect(p3.status).toBe(200);
    expect(p3.body.data.status).toBe('COMPLETED');
    expect(Number(p3.body.data.finalAmount)).toBe(650);

    // 10. Status history & Notification verification
    const histRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/history`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.length).toBeGreaterThanOrEqual(8);

    const custNotifs = await prisma.notification.findMany({
      where: { userId: customerUserId },
    });
    expect(custNotifs.length).toBeGreaterThan(0);

    // 11. Availability check: Tuesday booking rejected for Monday-only worker
    const tuesdayBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId,
        territoryId: pilotTerritoryId,
        scheduledStart: '2026-12-15T10:00:00.000Z', // Tuesday
        scheduledEnd: '2026-12-15T11:00:00.000Z',
        serviceAddress: 'House 55, Kumbalanghi',
      });
    createdBookingIds.push(tuesdayBooking.body.data.id);

    const tuesdayAssign = await request(app)
      .post(`/api/v1/bookings/${tuesdayBooking.body.data.id}/assign`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ workerId: worker1Id });
    expect(tuesdayAssign.status).toBe(400);
  });
});
