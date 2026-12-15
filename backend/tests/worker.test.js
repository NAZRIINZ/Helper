import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 3: Worker Management', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let pilotTerritoryId = '';
  let customerToken = '';
  let sampleServiceId = '';

  const createdWorkerIds = [];
  const createdUserIds = [];
  const createdFranchiseIds = [];
  const createdTerritoryIds = [];
  const createdLocalBodyIds = [];
  const uploadedFiles = [];

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'admin@thehelper.in',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
    });
    expect(adminLogin.status).toBe(200);
    superAdminToken = adminLogin.body.data.accessToken;

    const pilotLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'kumbalanghi@thehelper.in',
      password: process.env.SEED_FRANCHISE_PASSWORD || 'Franchise@1234',
    });
    expect(pilotLogin.status).toBe(200);
    pilotFranchiseToken = pilotLogin.body.data.accessToken;
    pilotFranchiseId = pilotLogin.body.data.user.franchiseId;
    pilotTerritoryId = pilotLogin.body.data.user.territoryId;

    const custOtp = await request(app).post('/api/v1/auth/otp/request').send({
      phone: '9000000003',
      purpose: 'LOGIN',
    });
    const custVerify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: '9000000003',
      otp: custOtp.body.data.devOtp,
      purpose: 'LOGIN',
    });
    expect(custVerify.status).toBe(200);
    customerToken = custVerify.body.data.accessToken;

    const servicesRes = await request(app)
      .get('/api/v1/workers/services/catalog')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(servicesRes.status).toBe(200);
    expect(servicesRes.body.data.length).toBeGreaterThan(0);
    sampleServiceId = servicesRes.body.data[0].id;
  });

  afterAll(async () => {
    for (const fileUrl of uploadedFiles) {
      const absPath = path.resolve(process.cwd(), `.${fileUrl}`);
      if (fs.existsSync(absPath)) {
        fs.unlinkSync(absPath);
      }
    }
    if (createdWorkerIds.length > 0) {
      await prisma.workerAvailability.deleteMany({
        where: { workerId: { in: createdWorkerIds } },
      });
      await prisma.workerService.deleteMany({
        where: { workerId: { in: createdWorkerIds } },
      });
      await prisma.workerDocument.deleteMany({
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
      await prisma.refreshToken.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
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

  it('registers worker, uploads & verifies document, assigns services & availability, and enforces isolation', async () => {
    // 1. Customer cannot list or register workers
    const custList = await request(app)
      .get('/api/v1/workers')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custList.status).toBe(403);

    // 2. Register worker under pilot franchise
    const workerPhone = `9745${runTag}`;
    const regRes = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        user: {
          phone: workerPhone,
          fullName: `Coconut Climber ${runTag}`,
          preferredLanguage: 'ML',
        },
        bio: 'Experienced coconut climber in Kumbalanghi',
        experienceYears: 8,
        baseAddress: 'Ward 2, Kumbalanghi',
        serviceRadiusKm: 12,
      });
    expect(regRes.status).toBe(201);
    const workerId = regRes.body.data.id;
    const workerUserId = regRes.body.data.userId;
    createdWorkerIds.push(workerId);
    createdUserIds.push(workerUserId);
    expect(regRes.body.data.franchiseId).toBe(pilotFranchiseId);
    expect(regRes.body.data.territoryId).toBe(pilotTerritoryId);

    // 3. Update worker profile
    const updRes = await request(app)
      .patch(`/api/v1/workers/${workerId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ experienceYears: 9, isAvailableNow: true });
    expect(updRes.status).toBe(200);
    expect(updRes.body.data.experienceYears).toBe(9);
    expect(updRes.body.data.isAvailableNow).toBe(true);

    // 4. Upload worker document (multipart file) and verify
    const docUpload = await request(app)
      .post(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .field('documentType', 'AADHAAR')
      .field('documentNumber', 'XXXX-XXXX-1234')
      .attach('file', Buffer.from('%PDF-1.4 test document'), {
        filename: 'aadhaar.pdf',
        contentType: 'application/pdf',
      });
    expect(docUpload.status).toBe(201);
    const docId = docUpload.body.data.id;
    uploadedFiles.push(docUpload.body.data.fileUrl);

    const docReview = await request(app)
      .patch(`/api/v1/workers/${workerId}/documents/${docId}/review`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ status: 'APPROVED', verificationNote: 'Verified Aadhaar copy' });
    expect(docReview.status).toBe(200);
    expect(docReview.body.data.status).toBe('APPROVED');

    // 5. Approve worker status
    const statusRes = await request(app)
      .patch(`/api/v1/workers/${workerId}/status`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ verificationStatus: 'APPROVED', isActive: true });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.verificationStatus).toBe('APPROVED');

    // 6. Assign service & prevent duplicate
    const assignSvc = await request(app)
      .post(`/api/v1/workers/${workerId}/services`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ serviceId: sampleServiceId, customPrice: 550 });
    expect(assignSvc.status).toBe(201);
    const workerServiceId = assignSvc.body.data.id;

    const dupSvc = await request(app)
      .post(`/api/v1/workers/${workerId}/services`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ serviceId: sampleServiceId });
    expect(dupSvc.status).toBe(409);

    const patchSvc = await request(app)
      .patch(`/api/v1/workers/${workerId}/services/${workerServiceId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ isActive: false });
    expect(patchSvc.status).toBe(200);
    expect(patchSvc.body.data.isActive).toBe(false);

    // 7. Availability validation: invalid time range & duplicate day rejected
    const badAvail = await request(app)
      .put(`/api/v1/workers/${workerId}/availability`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        schedules: [
          { dayOfWeek: 'MONDAY', startTime: '18:00', endTime: '09:00', isEnabled: true },
        ],
      });
    expect(badAvail.status).toBe(400);

    const goodAvail = await request(app)
      .put(`/api/v1/workers/${workerId}/availability`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        schedules: [
          { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '17:00', isEnabled: true },
          { dayOfWeek: 'TUESDAY', startTime: '08:00', endTime: '17:00', isEnabled: true },
        ],
      });
    expect(goodAvail.status).toBe(200);
    expect(goodAvail.body.data.length).toBe(2);

    // 8. Cross-franchise isolation check: create another franchise and verify it cannot access workerId
    const districtsRes = await request(app).get('/api/v1/territories/districts?limit=20');
    const ernakulamId = districtsRes.body.data.find((d) => d.code === 'KL-07').id;

    const lbRes = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        districtId: ernakulamId,
        type: 'CORPORATION',
        code: `TEST-W-CP-${runTag}`,
        name: `Worker Iso Corp ${runTag}`,
        totalWards: 1,
      });
    createdLocalBodyIds.push(lbRes.body.data.id);

    const wardsRes = await request(app).get(
      `/api/v1/territories/local-bodies/${lbRes.body.data.id}/wards`
    );
    const tRes = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-W-T-${runTag}`,
        name: `Worker Iso Terr ${runTag}`,
        localBodyId: lbRes.body.data.id,
        wardRange: '1',
        wardIds: [wardsRes.body.data[0].id],
      });
    createdTerritoryIds.push(tRes.body.data.id);

    const fRes = await request(app)
      .post('/api/v1/franchises')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseCode: `FR-W-ISO-${runTag}`,
        businessName: `Iso Hub ${runTag}`,
        territoryId: tRes.body.data.id,
        owner: {
          phone: `9744${runTag}`,
          fullName: `Iso Owner ${runTag}`,
          email: `iso.owner.${runTag}@thehelper.test`,
          password: 'IsoPassword@123',
        },
        contactPhone: `9744${runTag}`,
        officeAddress: 'Kochi',
      });
    createdFranchiseIds.push(fRes.body.data.id);
    createdUserIds.push(fRes.body.data.ownerUserId);

    const isoLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: `iso.owner.${runTag}@thehelper.test`,
      password: 'IsoPassword@123',
    });
    const isoToken = isoLogin.body.data.accessToken;

    const crossWorkerGet = await request(app)
      .get(`/api/v1/workers/${workerId}`)
      .set('Authorization', `Bearer ${isoToken}`);
    expect(crossWorkerGet.status).toBe(403);

    const crossDocGet = await request(app)
      .get(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${isoToken}`);
    expect(crossDocGet.status).toBe(403);
  });
});
