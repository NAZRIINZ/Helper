import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 4: Service Management', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let customerToken = '';

  const createdCategoryIds = [];
  const createdServiceIds = [];
  const createdWorkerIds = [];
  const createdUserIds = [];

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
  });

  afterAll(async () => {
    if (createdWorkerIds.length > 0) {
      await prisma.workerService.deleteMany({
        where: { workerId: { in: createdWorkerIds } },
      });
      await prisma.worker.deleteMany({
        where: { id: { in: createdWorkerIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (createdServiceIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: createdServiceIds } },
      });
      await prisma.service.deleteMany({
        where: { id: { in: createdServiceIds } },
      });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: createdCategoryIds } },
      });
      await prisma.serviceCategory.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('manages categories, services, pricing, authorization, and worker integration', async () => {
    // 1. Public list of seeded categories (16)
    const listCats = await request(app).get('/api/v1/services/categories?limit=25');
    expect(listCats.status).toBe(200);
    expect(listCats.body.data.length).toBeGreaterThanOrEqual(16);

    // 2. Non-SUPER_ADMIN cannot create categories or services
    const unauthCat = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ slug: `unauth-${runTag}`, name: `Unauth ${runTag}` });
    expect(unauthCat.status).toBe(403);

    const franchiseCat = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ slug: `unauth-fr-${runTag}`, name: `Unauth Fr ${runTag}` });
    expect(franchiseCat.status).toBe(403);

    // 3. Create category & prevent duplicate
    const catRes = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        slug: `test-cat-${runTag}`,
        name: `Test Solar Care ${runTag}`,
        nameMl: 'സോളാർ കെയർ',
        sortOrder: 99,
      });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.data.id;
    createdCategoryIds.push(categoryId);

    const dupCat = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        slug: `test-cat-${runTag}`,
        name: `Duplicate ${runTag}`,
      });
    expect(dupCat.status).toBe(409);

    // Update category
    const updCat = await request(app)
      .patch(`/api/v1/services/categories/${categoryId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ description: 'Solar panel cleaning & maintenance' });
    expect(updCat.status).toBe(200);
    expect(updCat.body.data.description).toBe('Solar panel cleaning & maintenance');

    // 4. Reject negative basePrice
    const badPriceSvc = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId,
        slug: `test-svc-bad-${runTag}`,
        name: 'Bad Price Service',
        basePrice: -100,
      });
    expect(badPriceSvc.status).toBe(400);

    // 5. Create service & update pricing
    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId,
        slug: `test-svc-${runTag}`,
        name: `Solar Panel Wash ${runTag}`,
        nameMl: 'സോളാർ പാനൽ ക്ലീനിംഗ്',
        basePrice: 750,
        unitLabel: 'per visit',
        estimatedMins: 90,
      });
    expect(svcRes.status).toBe(201);
    const serviceId = svcRes.body.data.id;
    createdServiceIds.push(serviceId);

    const priceRes = await request(app)
      .patch(`/api/v1/services/${serviceId}/pricing`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ basePrice: 800, unitLabel: 'per roof' });
    expect(priceRes.status).toBe(200);
    expect(Number(priceRes.body.data.basePrice)).toBe(800);
    expect(priceRes.body.data.unitLabel).toBe('per roof');

    // 6. Worker Integration: assign active service with customPrice, then deactivate service
    const wReg = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        franchiseId: pilotFranchiseId,
        user: {
          phone: `9633${runTag}`,
          fullName: `Service Test Worker ${runTag}`,
        },
        experienceYears: 3,
      });
    expect(wReg.status).toBe(201);
    const workerId = wReg.body.data.id;
    createdWorkerIds.push(workerId);
    createdUserIds.push(wReg.body.data.userId);

    const assignActive = await request(app)
      .post(`/api/v1/workers/${workerId}/services`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ serviceId, customPrice: 950 });
    expect(assignActive.status).toBe(201);
    expect(Number(assignActive.body.data.customPrice)).toBe(950);

    // Update service basePrice -> worker customPrice must remain preserved
    await request(app)
      .patch(`/api/v1/services/${serviceId}/pricing`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ basePrice: 850 });

    const workerDetails = await request(app)
      .get(`/api/v1/workers/${workerId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(workerDetails.status).toBe(200);
    expect(Number(workerDetails.body.data.workerServices[0].customPrice)).toBe(950);

    // Deactivate service -> existing worker assignment stays, but new assignment is rejected
    const deactSvc = await request(app)
      .patch(`/api/v1/services/${serviceId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false });
    expect(deactSvc.status).toBe(200);
    expect(deactSvc.body.data.isActive).toBe(false);

    const w2Reg = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        franchiseId: pilotFranchiseId,
        user: {
          phone: `9632${runTag}`,
          fullName: `Service Test Worker2 ${runTag}`,
        },
      });
    createdWorkerIds.push(w2Reg.body.data.id);
    createdUserIds.push(w2Reg.body.data.userId);

    const assignInactive = await request(app)
      .post(`/api/v1/workers/${w2Reg.body.data.id}/services`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({ serviceId });
    expect(assignInactive.status).toBe(404);
  });
});
