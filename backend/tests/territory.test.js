import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 2 Stage 1: Territory & Geography Management', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let franchiseToken = '';
  let customerToken = '';
  let ernakulamId = '';
  let pilotTerritoryId = '';

  const createdLocalBodyIds = [];
  const createdTerritoryIds = [];

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'admin@thehelper.in',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
    });
    expect(adminLogin.status).toBe(200);
    superAdminToken = adminLogin.body.data.accessToken;

    const franchiseLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'kumbalanghi@thehelper.in',
      password: process.env.SEED_FRANCHISE_PASSWORD || 'Franchise@1234',
    });
    expect(franchiseLogin.status).toBe(200);
    franchiseToken = franchiseLogin.body.data.accessToken;
    pilotTerritoryId = franchiseLogin.body.data.user.territoryId;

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
    if (createdTerritoryIds.length > 0) {
      await prisma.ward.updateMany({
        where: { territoryId: { in: createdTerritoryIds } },
        data: { territoryId: null },
      });
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: createdTerritoryIds } },
      });
      await prisma.territory.deleteMany({
        where: { id: { in: createdTerritoryIds } },
      });
    }
    if (createdLocalBodyIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: createdLocalBodyIds } },
      });
      await prisma.localBody.deleteMany({
        where: { id: { in: createdLocalBodyIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('lists all 14 Kerala districts', async () => {
    const res = await request(app).get('/api/v1/territories/districts?limit=20');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(14);
    const ekm = res.body.data.find((d) => d.code === 'KL-07');
    expect(ekm).toBeDefined();
    ernakulamId = ekm.id;
  });

  it('blocks non-SUPER_ADMIN from creating local bodies or territories', async () => {
    const res1 = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        districtId: ernakulamId,
        type: 'GRAMA_PANCHAYAT',
        code: `TEST-UNAUTH-${runTag}`,
        name: 'Unauthorized Panchayat',
        totalWards: 2,
      });
    expect(res1.status).toBe(403);

    const res2 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${franchiseToken}`)
      .send({
        code: `TEST-UNAUTH-T-${runTag}`,
        name: 'Unauthorized Territory',
        localBodyId: ernakulamId,
      });
    expect(res2.status).toBe(403);
  });

  it('enforces single exclusive territory per Grama Panchayat', async () => {
    const lbRes = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        districtId: ernakulamId,
        type: 'GRAMA_PANCHAYAT',
        code: `TEST-GP-${runTag}`,
        name: `Test Panchayat ${runTag}`,
        totalWards: 3,
      });
    expect(lbRes.status).toBe(201);
    const gpId = lbRes.body.data.id;
    createdLocalBodyIds.push(gpId);

    const t1 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-GP1-${runTag}`,
        name: `GP Territory 1 ${runTag}`,
        localBodyId: gpId,
      });
    expect(t1.status).toBe(201);
    expect(t1.body.data.wards.length).toBe(3);
    createdTerritoryIds.push(t1.body.data.id);

    const t2 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-GP2-${runTag}`,
        name: `GP Territory 2 ${runTag}`,
        localBodyId: gpId,
      });
    expect(t2.status).toBe(409);
  });

  it('enforces 1-5 wards per Municipality territory and prevents duplicate ward assignment', async () => {
    const lbRes = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        districtId: ernakulamId,
        type: 'MUNICIPALITY',
        code: `TEST-MC-${runTag}`,
        name: `Test Municipality ${runTag}`,
        totalWards: 7,
      });
    expect(lbRes.status).toBe(201);
    const mcId = lbRes.body.data.id;
    createdLocalBodyIds.push(mcId);

    const wardsRes = await request(app).get(`/api/v1/territories/local-bodies/${mcId}/wards`);
    expect(wardsRes.status).toBe(200);
    const wards = wardsRes.body.data;
    expect(wards.length).toBe(7);

    // 6 wards should fail
    const fail6 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-MC-FAIL-${runTag}`,
        name: 'Too many wards',
        localBodyId: mcId,
        wardIds: wards.slice(0, 6).map((w) => w.id),
      });
    expect(fail6.status).toBe(400);

    // 5 wards should succeed
    const ok5 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-MC1-${runTag}`,
        name: `MC Territory 1 ${runTag}`,
        localBodyId: mcId,
        wardRange: '1-5',
        wardIds: wards.slice(0, 5).map((w) => w.id),
      });
    expect(ok5.status).toBe(201);
    createdTerritoryIds.push(ok5.body.data.id);

    // Overlapping ward should fail with 409
    const overlap = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-MC-OVERLAP-${runTag}`,
        name: 'Overlap',
        localBodyId: mcId,
        wardIds: [wards[0].id, wards[5].id],
      });
    expect(overlap.status).toBe(409);

    // Remaining 2 wards should succeed
    const ok2 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-MC2-${runTag}`,
        name: `MC Territory 2 ${runTag}`,
        localBodyId: mcId,
        wardRange: '6-7',
        wardIds: wards.slice(5, 7).map((w) => w.id),
      });
    expect(ok2.status).toBe(201);
    createdTerritoryIds.push(ok2.body.data.id);
  });

  it('enforces exactly 1 ward per Corporation territory', async () => {
    const lbRes = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        districtId: ernakulamId,
        type: 'CORPORATION',
        code: `TEST-CP-${runTag}`,
        name: `Test Corporation ${runTag}`,
        totalWards: 2,
      });
    expect(lbRes.status).toBe(201);
    const cpId = lbRes.body.data.id;
    createdLocalBodyIds.push(cpId);

    const wardsRes = await request(app).get(`/api/v1/territories/local-bodies/${cpId}/wards`);
    const wards = wardsRes.body.data;

    const fail2 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-CP-FAIL-${runTag}`,
        name: 'Two wards fail',
        localBodyId: cpId,
        wardIds: wards.map((w) => w.id),
      });
    expect(fail2.status).toBe(400);

    const ok1 = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-T-CP1-${runTag}`,
        name: `CP Territory 1 ${runTag}`,
        localBodyId: cpId,
        wardRange: '1',
        wardIds: [wards[0].id],
      });
    expect(ok1.status).toBe(201);
    const cpTerritoryId = ok1.body.data.id;
    createdTerritoryIds.push(cpTerritoryId);

    // Update name and toggle status
    const patchRes = await request(app)
      .patch(`/api/v1/territories/${cpTerritoryId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ name: `CP Territory Updated ${runTag}` });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.name).toBe(`CP Territory Updated ${runTag}`);

    const statusRes = await request(app)
      .patch(`/api/v1/territories/${cpTerritoryId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.isActive).toBe(false);

    // Franchise Admin can view own territory but is blocked from another territory
    const ownView = await request(app)
      .get(`/api/v1/territories/${pilotTerritoryId}`)
      .set('Authorization', `Bearer ${franchiseToken}`);
    expect(ownView.status).toBe(200);

    const otherView = await request(app)
      .get(`/api/v1/territories/${cpTerritoryId}`)
      .set('Authorization', `Bearer ${franchiseToken}`);
    expect(otherView.status).toBe(403);
  });
});
