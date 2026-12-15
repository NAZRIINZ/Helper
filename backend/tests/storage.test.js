import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { Readable } from 'stream';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { parseEnv } from '../src/config/env.js';
import { prisma } from '../src/config/database.js';
import { createApp } from '../src/app.js';
import {
  assertSafeKey,
  createStorageService,
  resolveStorageKeyFromUrl,
  storageService,
} from '../src/utils/storage.js';
import { validateFileMagicBytes } from '../src/middleware/upload.js';

const require = createRequire(import.meta.url);
const cjsWorkerService = require('../src/modules/workers/worker.service.js');
const cjsStorageService = require('../src/utils/storage.js').storageService;
const { AppError } = require('../src/utils/errors.js');

describe('Phase 11 Stage 4: File Storage Preparation & Security', () => {
  const app = createApp();
  const runTag = Date.now().toString().slice(-6);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-storage-test-'));

  let superAdminToken = '';
  let pilotFranchiseToken = '';
  let pilotFranchiseId = '';
  let isoFranchiseToken = '';
  let workerId = '';

  const createdWorkerIds = [];
  const createdFranchiseIds = [];
  const createdTerritoryIds = [];
  const createdLocalBodyIds = [];
  const createdUserIds = [];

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

    const wRes = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        franchiseId: pilotFranchiseId,
        user: { phone: `9145${runTag}`, fullName: `Storage Worker ${runTag}` },
      });
    workerId = wRes.body.data.id;
    createdWorkerIds.push(workerId);
    createdUserIds.push(wRes.body.data.userId);

    // Create second franchise for cross-franchise document access test
    const dRes = await request(app).get('/api/v1/territories/districts?limit=20');
    const ekmId = dRes.body.data.find((d) => d.code === 'KL-07').id;

    const lbRes = await request(app)
      .post('/api/v1/territories/local-bodies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        districtId: ekmId,
        type: 'CORPORATION',
        code: `STG-CP-${runTag}`,
        name: `Storage Corp ${runTag}`,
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
        code: `STG-T-${runTag}`,
        name: `Storage Terr ${runTag}`,
        localBodyId: lbRes.body.data.id,
        wardRange: '1',
        wardIds: [wardsRes.body.data[0].id],
      });
    createdTerritoryIds.push(tRes.body.data.id);

    const fRes = await request(app)
      .post('/api/v1/franchises')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        franchiseCode: `STG-FR-${runTag}`,
        businessName: `Storage Iso Hub ${runTag}`,
        territoryId: tRes.body.data.id,
        owner: {
          phone: `9144${runTag}`,
          fullName: `Storage Iso Owner ${runTag}`,
          email: `stg.iso.${runTag}@thehelper.test`,
          password: 'IsoPassword@123',
        },
        contactPhone: `9144${runTag}`,
        officeAddress: 'Kochi',
      });
    createdFranchiseIds.push(fRes.body.data.id);
    createdUserIds.push(fRes.body.data.ownerUserId);

    const isoLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: `stg.iso.${runTag}@thehelper.test`,
      password: 'IsoPassword@123',
    });
    isoFranchiseToken = isoLogin.body.data.accessToken;
  });

  afterAll(async () => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (createdWorkerIds.length > 0) {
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

  it('validates cloud storage environment variables', () => {
    const missingR2 = parseEnv({
      STORAGE_PROVIDER: 'r2',
      STORAGE_BUCKET: 'helper-kyc',
    });
    expect(missingR2.success).toBe(false);

    const validR2 = parseEnv({
      STORAGE_PROVIDER: 'r2',
      STORAGE_BUCKET: 'helper-kyc',
      STORAGE_REGION: 'auto',
      STORAGE_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      STORAGE_ACCESS_KEY_ID: 'key-id',
      STORAGE_SECRET_ACCESS_KEY: 'secret-key',
    });
    expect(validR2.success).toBe(true);
  });

  it('supports local upload, stream retrieval, deletion, and blocks path traversal', async () => {
    expect(() => assertSafeKey('../etc/passwd')).toThrow();
    expect(resolveStorageKeyFromUrl('/uploads/worker-documents/abc.pdf')).toBe(
      'worker-documents/abc.pdf'
    );

    const localSvc = createStorageService({
      STORAGE_PROVIDER: 'local',
      LOCAL_UPLOAD_DIR: tempDir,
    });

    const uploaded = await localSvc.uploadFile({
      key: 'worker-documents/sample.pdf',
      buffer: Buffer.from('%PDF-1.4 test'),
      contentType: 'application/pdf',
    });
    expect(uploaded.fileUrl).toBe('/uploads/worker-documents/sample.pdf');

    const { stream, contentType } = await localSvc.getFileStream('worker-documents/sample.pdf');
    expect(contentType).toBe('application/pdf');
    await new Promise((resolve) => {
      stream.once('close', resolve);
      stream.once('error', resolve);
      stream.destroy();
    });

    const del = await localSvc.deleteFile('worker-documents/sample.pdf');
    expect(del.deleted).toBe(true);
  });

  it('supports mocked cloud R2/S3 upload, delete, and safe failure handling', async () => {
    const mockClient = {
      putObject: vi.fn().mockResolvedValue({}),
      getObject: vi.fn().mockResolvedValue({
        Body: Readable.from(Buffer.from('ok')),
        ContentType: 'image/png',
      }),
      deleteObject: vi.fn().mockResolvedValue({}),
    };

    const r2Svc = createStorageService(
      {
        STORAGE_PROVIDER: 'r2',
        STORAGE_BUCKET: 'helper-kyc',
      },
      mockClient
    );

    const res = await r2Svc.uploadFile({
      key: 'worker-documents/test.png',
      buffer: Buffer.from('png'),
      contentType: 'image/png',
    });
    expect(res.fileUrl).toBe('storage://worker-documents/test.png');
    expect(mockClient.putObject).toHaveBeenCalledTimes(1);

    await r2Svc.deleteFile('worker-documents/test.png');
    expect(mockClient.deleteObject).toHaveBeenCalledTimes(1);

    mockClient.putObject.mockRejectedValueOnce(new Error('secret-key-failure'));
    await expect(
      r2Svc.uploadFile({
        key: 'worker-documents/fail.png',
        buffer: Buffer.from('png'),
        contentType: 'image/png',
      })
    ).rejects.toMatchObject({ statusCode: 502, code: 'STORAGE_ERROR' });
  });

  it('enforces file type, size, authenticated download, cross-franchise isolation, and delete', async () => {
    // Invalid MIME type
    const badMime = await request(app)
      .post(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .field('documentType', 'AADHAAR')
      .attach('file', Buffer.from('console.log(1)'), {
        filename: 'script.js',
        contentType: 'application/javascript',
      });
    expect(badMime.status).toBe(400);

    // Oversized file (> 5MB)
    const bigBuf = Buffer.alloc(5 * 1024 * 1024 + 100, 0x41);
    const tooBig = await request(app)
      .post(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .field('documentType', 'AADHAAR')
      .attach('file', bigBuf, {
        filename: 'huge.pdf',
        contentType: 'application/pdf',
      });
    expect(tooBig.status).toBe(400);
    expect(tooBig.body.code).toBe('FILE_UPLOAD_ERROR');

    // Valid upload
    const okUpload = await request(app)
      .post(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .field('documentType', 'AADHAAR')
      .attach('file', Buffer.from('%PDF-1.4 valid'), {
        filename: 'kyc.pdf',
        contentType: 'application/pdf',
      });
    expect(okUpload.status).toBe(201);
    const docId = okUpload.body.data.id;

    // Authorized file download
    const okGet = await request(app)
      .get(`/api/v1/workers/${workerId}/documents/${docId}/file`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(okGet.status).toBe(200);

    // Cross-franchise file download blocked
    const crossGet = await request(app)
      .get(`/api/v1/workers/${workerId}/documents/${docId}/file`)
      .set('Authorization', `Bearer ${isoFranchiseToken}`);
    expect(crossGet.status).toBe(403);

    // Delete document & physical file
    const delRes = await request(app)
      .delete(`/api/v1/workers/${workerId}/documents/${docId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(delRes.status).toBe(200);
  });

  it('prevents startup without cloud adapter, validates magic bytes, and handles legacy/missing files', async () => {
    const unreadyR2 = createStorageService({
      STORAGE_PROVIDER: 'r2',
      STORAGE_BUCKET: 'helper-kyc',
    });
    expect(() => unreadyR2.assertReady()).toThrowError(/STORAGE_PROVIDER="r2"/);

    const readyLocal = createStorageService({
      STORAGE_PROVIDER: 'local',
      LOCAL_UPLOAD_DIR: tempDir,
    });
    expect(readyLocal.assertReady()).toBe(true);

    // Legacy path resolution
    expect(resolveStorageKeyFromUrl('uploads/worker-documents/legacy.pdf')).toBe(
      'worker-documents/legacy.pdf'
    );

    // Magic-byte validation helper checks
    expect(validateFileMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg')).toBe(true);
    expect(
      validateFileMagicBytes(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        'image/png'
      )
    ).toBe(true);
    expect(
      validateFileMagicBytes(Buffer.from('RIFF1234WEBP', 'ascii'), 'image/webp')
    ).toBe(true);
    expect(validateFileMagicBytes(Buffer.from('<html>fake</html>'), 'application/pdf')).toBe(false);

    // Spoofed PDF rejected at upload route
    const spoofedPdf = await request(app)
      .post(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .field('documentType', 'AADHAAR')
      .attach('file', Buffer.from('<html>not a pdf</html>'), {
        filename: 'spoof.pdf',
        contentType: 'application/pdf',
      });
    expect(spoofedPdf.status).toBe(400);

    // Legacy local file retrieval via authorized endpoint
    const legacyKey = `worker-documents/legacy-${runTag}.pdf`;
    await storageService.uploadFile({
      key: legacyKey,
      buffer: Buffer.from('%PDF-1.4 legacy'),
      contentType: 'application/pdf',
    });
    const legacyDoc = await prisma.workerDocument.create({
      data: {
        workerId,
        documentType: 'AADHAAR',
        fileUrl: `/uploads/${legacyKey}`,
      },
    });

    const legacyGet = await request(app)
      .get(`/api/v1/workers/${workerId}/documents/${legacyDoc.id}/file`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(legacyGet.status).toBe(200);

    // Missing physical file returns controlled 404 without path disclosure
    await storageService.deleteFile(legacyKey);
    const missingGet = await request(app)
      .get(`/api/v1/workers/${workerId}/documents/${legacyDoc.id}/file`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(missingGet.status).toBe(404);
    expect(JSON.stringify(missingGet.body)).not.toContain(legacyKey);

    await prisma.workerDocument.delete({ where: { id: legacyDoc.id } });
  });

  it('cleans up uploaded files on DB failure, preserves DB record on storage delete failure, and blocks cross-worker access', async () => {
    const docsDir = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || './uploads', 'worker-documents');
    const beforeFiles = fs.existsSync(docsDir) ? fs.readdirSync(docsDir) : [];

    // 1. DB insert failure cleans up newly uploaded file
    const addDocSpy = vi
      .spyOn(cjsWorkerService, 'addWorkerDocument')
      .mockRejectedValueOnce(new Error('Simulated DB insert failure'));

    const failedUpload = await request(app)
      .post(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .field('documentType', 'AADHAAR')
      .attach('file', Buffer.from('%PDF-1.4 rollback'), {
        filename: 'rollback.pdf',
        contentType: 'application/pdf',
      });

    expect(failedUpload.status).toBe(500);
    addDocSpy.mockRestore();

    const afterFiles = fs.existsSync(docsDir) ? fs.readdirSync(docsDir) : [];
    expect(afterFiles).toEqual(beforeFiles);

    // 2. Storage delete failure preserves DB record
    const okUpload = await request(app)
      .post(`/api/v1/workers/${workerId}/documents`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .field('documentType', 'AADHAAR')
      .attach('file', Buffer.from('%PDF-1.4 keep'), {
        filename: 'keep.pdf',
        contentType: 'application/pdf',
      });
    expect(okUpload.status).toBe(201);
    const docId = okUpload.body.data.id;

    const failDeleteSpy = vi
      .spyOn(cjsStorageService, 'deleteFile')
      .mockRejectedValueOnce(
        new AppError('Failed to delete document from cloud storage', 502, 'STORAGE_ERROR')
      );

    const failedDel = await request(app)
      .delete(`/api/v1/workers/${workerId}/documents/${docId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(failedDel.status).toBe(502);
    failDeleteSpy.mockRestore();

    const stillExists = await prisma.workerDocument.findUnique({ where: { id: docId } });
    expect(stillExists).not.toBeNull();

    // 3. Cross-worker and cross-franchise delete/download blocked
    const w2Res = await request(app)
      .post('/api/v1/workers')
      .set('Authorization', `Bearer ${pilotFranchiseToken}`)
      .send({
        franchiseId: pilotFranchiseId,
        user: { phone: `9146${runTag}`, fullName: `Other Worker ${runTag}` },
      });
    const worker2Id = w2Res.body.data.id;
    createdWorkerIds.push(worker2Id);
    createdUserIds.push(w2Res.body.data.userId);

    const otpReq = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: `+919146${runTag}`, purpose: 'LOGIN' });
    const otpVerify = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: `+919146${runTag}`,
      purpose: 'LOGIN',
      otp: otpReq.body.data.devOtp,
    });
    const worker2Token = otpVerify.body.data.accessToken;

    const crossWorkerGet = await request(app)
      .get(`/api/v1/workers/${workerId}/documents/${docId}/file`)
      .set('Authorization', `Bearer ${worker2Token}`);
    expect(crossWorkerGet.status).toBe(403);

    const crossWorkerDel = await request(app)
      .delete(`/api/v1/workers/${workerId}/documents/${docId}`)
      .set('Authorization', `Bearer ${worker2Token}`);
    expect(crossWorkerDel.status).toBe(403);

    const crossFranchiseDel = await request(app)
      .delete(`/api/v1/workers/${workerId}/documents/${docId}`)
      .set('Authorization', `Bearer ${isoFranchiseToken}`);
    expect(crossFranchiseDel.status).toBe(403);

    // Clean up doc cleanly
    const cleanDel = await request(app)
      .delete(`/api/v1/workers/${workerId}/documents/${docId}`)
      .set('Authorization', `Bearer ${pilotFranchiseToken}`);
    expect(cleanDel.status).toBe(200);
  });
});
