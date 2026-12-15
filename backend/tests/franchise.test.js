import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';

describe('Phase 2 Stage 2: Franchise & Franchise Staff Management', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let customerToken = '';
  let ernakulamId = '';

  const createdLocalBodyIds = [];
  const createdTerritoryIds = [];
  const createdFranchiseIds = [];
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

    const districtsRes = await request(app).get('/api/v1/territories/districts?limit=20');
    ernakulamId = districtsRes.body.data.find((d) => d.code === 'KL-07').id;
  });

  afterAll(async () => {
    if (createdFranchiseIds.length > 0) {
      await prisma.franchiseStaff.deleteMany({
        where: { franchiseId: { in: createdFranchiseIds } },
      });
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

  it('creates a franchise, enforces territory exclusivity and unique code, and updates status', async () => {
    // Create isolated local body + 2 territories (1 active, 1 inactive)
    const lbRes = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        districtId: ernakulamId,
        type: 'CORPORATION',
        code: `TEST-FR-CP-${runTag}`,
        name: `Test Franchise Corp ${runTag}`,
        totalWards: 2,
      });
    expect(lbRes.status).toBe(201);
    const cpId = lbRes.body.data.id;
    createdLocalBodyIds.push(cpId);

    const wardsRes = await request(app).get(`/api/v1/territories/local-bodies/${cpId}/wards`);
    const wards = wardsRes.body.data;

    const t1Res = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-FR-T1-${runTag}`,
        name: `Test Franchise Territory 1 ${runTag}`,
        localBodyId: cpId,
        wardRange: '1',
        wardIds: [wards[0].id],
      });
    expect(t1Res.status).toBe(201);
    const t1Id = t1Res.body.data.id;
    createdTerritoryIds.push(t1Id);

    const t2Res = await request(app)
      .post('/api/v1/territories')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: `TEST-FR-T2-${runTag}`,
        name: `Test Franchise Territory 2 ${runTag}`,
        localBodyId: cpId,
        wardRange: '2',
        wardIds: [wards[1].id],
      });
    expect(t2Res.status).toBe(201);
    const t2Id = t2Res.body.data.id;
    createdTerritoryIds.push(t2Id);

    await request(app)
      .patch(`/api/v1/territories/${t2Id}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false });

    // Inactive territory rejected
    const inactiveRes = await request(app)
      .post('/api/v1/franchises')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseCode: `FR-INACT-${runTag}`,
        businessName: 'Inactive Territory Franchise',
        territoryId: t2Id,
        owner: { phone: `9895${runTag}`, fullName: 'Test Owner Inactive' },
        contactPhone: `9895${runTag}`,
        officeAddress: 'MG Road, Kochi',
      });
    expect(inactiveRes.status).toBe(400);

    // Create franchise on active territory t1
    const ownerPhone = `9846${runTag}`;
    const createRes = await request(app)
      .post('/api/v1/franchises')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseCode: `FR-TEST-${runTag}`,
        businessName: `Kochi Ward 1 Helper Hub ${runTag}`,
        territoryId: t1Id,
        owner: {
          phone: ownerPhone,
          fullName: `Owner ${runTag}`,
          email: `owner.${runTag}@thehelper.test`,
          password: 'OwnerPass@123',
        },
        contactPhone: ownerPhone,
        officeAddress: 'Ward 1 Main Road, Kochi',
      });
    expect(createRes.status).toBe(201);
    const franchiseId = createRes.body.data.id;
    const ownerUserId = createRes.body.data.ownerUserId;
    createdFranchiseIds.push(franchiseId);
    createdUserIds.push(ownerUserId);

    // Duplicate franchiseCode rejected
    const dupCodeRes = await request(app)
      .post('/api/v1/franchises')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseCode: `FR-TEST-${runTag}`,
        businessName: 'Duplicate Code',
        territoryId: t2Id,
        owner: { phone: `9845${runTag}`, fullName: 'Other Owner' },
        contactPhone: `9845${runTag}`,
        officeAddress: 'Kochi',
      });
    expect(dupCodeRes.status).toBe(409);

    // Territory exclusivity rejected
    const dupTerrRes = await request(app)
      .post('/api/v1/franchises')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseCode: `FR-DUPT-${runTag}`,
        businessName: 'Duplicate Territory',
        territoryId: t1Id,
        owner: { phone: `9844${runTag}`, fullName: 'Other Owner 2' },
        contactPhone: `9844${runTag}`,
        officeAddress: 'Kochi',
      });
    expect(dupTerrRes.status).toBe(409);

    // Update franchise details and status
    const patchRes = await request(app)
      .patch(`/api/v1/franchises/${franchiseId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ businessName: `Updated Hub ${runTag}` });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.businessName).toBe(`Updated Hub ${runTag}`);

    const statusRes = await request(app)
      .patch(`/api/v1/franchises/${franchiseId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'APPROVED', isActive: true });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.status).toBe('APPROVED');

    // Franchise Admin isolation: pilot franchise cannot view or modify test franchise
    const crossGet = await request(app)
      .get(`/api/v1/franchises/${franchiseId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(crossGet.status).toBe(403);

    const ownGet = await request(app)
      .get(`/api/v1/franchises/${pilotFranchiseId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(ownGet.status).toBe(200);

    // Customer cannot access franchise routes
    const custRes = await request(app)
      .get('/api/v1/franchises')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custRes.status).toBe(403);

    // Staff management on new franchise by its owner
    const ownerLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: `owner.${runTag}@thehelper.test`,
      password: 'OwnerPass@123',
    });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.body.data.accessToken;

    const staffPhone = `9843${runTag}`;
    const addStaffRes = await request(app)
      .post(`/api/v1/franchises/${franchiseId}/staff`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        user: {
          phone: staffPhone,
          fullName: `Staff ${runTag}`,
          email: `staff.${runTag}@thehelper.test`,
          password: 'StaffPass@123',
        },
        designation: 'Coordinator',
      });
    expect(addStaffRes.status).toBe(201);
    const staffId = addStaffRes.body.data.id;
    createdUserIds.push(addStaffRes.body.data.userId);

    // Duplicate staff assignment rejected
    const dupStaffRes = await request(app)
      .post(`/api/v1/franchises/${franchiseId}/staff`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        userId: addStaffRes.body.data.userId,
        designation: 'Manager',
      });
    expect(dupStaffRes.status).toBe(409);

    // Update staff designation and active status
    const updateStaffRes = await request(app)
      .patch(`/api/v1/franchises/${franchiseId}/staff/${staffId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ designation: 'Senior Coordinator', isActive: false });
    expect(updateStaffRes.status).toBe(200);
    expect(updateStaffRes.body.data.designation).toBe('Senior Coordinator');
    expect(updateStaffRes.body.data.isActive).toBe(false);

    // Cross-franchise staff access blocked
    const crossStaff = await request(app)
      .get(`/api/v1/franchises/${franchiseId}/staff`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(crossStaff.status).toBe(403);
  });
});
