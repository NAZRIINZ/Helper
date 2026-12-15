const { Router } = require('express');
const { RoleName } = require('@prisma/client');
const { authenticate, requireRoles } = require('../../middleware/auth');
const { uploadWorkerDoc, validateWorkerDocSignature } = require('../../middleware/upload');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const { buildWorkerDocumentKey, storageService } = require('../../utils/storage');
const {
  assignWorkerFranchiseSchema,
  assignWorkerServiceSchema,
  createWorkerDocumentSchema,
  docParamSchema,
  idParamSchema,
  registerWorkerSchema,
  reviewWorkerDocumentSchema,
  serviceParamSchema,
  updateWorkerSchema,
  updateWorkerServiceSchema,
  updateWorkerStatusSchema,
  upsertAvailabilitySchema,
} = require('./worker.schema');
const workerService = require('./worker.service');

const router = Router();

const STAFF_AND_ADMIN = [
  RoleName.SUPER_ADMIN,
  RoleName.FRANCHISE_ADMIN,
  RoleName.FRANCHISE_STAFF,
];
const ALL_WORKER_ACTORS = [...STAFF_AND_ADMIN, RoleName.WORKER];

// Available services catalog for worker assignment
router.get('/services/catalog', authenticate, async (req, res, next) => {
  try {
    const services = await workerService.listAvailableServices(req.query);
    sendSuccess(res, services, 'Available services fetched');
  } catch (err) {
    next(err);
  }
});

// Worker Profile Management
router.get(
  '/',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  async (req, res, next) => {
    try {
      const { items, meta } = await workerService.listWorkers(req.query, req.user);
      sendSuccess(res, items, 'Workers fetched', 200, meta);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ body: registerWorkerSchema }),
  async (req, res, next) => {
    try {
      const worker = await workerService.registerWorker(req.body, req.user, req.ip);
      sendSuccess(res, worker, 'Worker registered', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const worker = await workerService.getWorkerById(req.params.id, req.user);
      sendSuccess(res, worker, 'Worker details fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: idParamSchema, body: updateWorkerSchema }),
  async (req, res, next) => {
    try {
      const updated = await workerService.updateWorker(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, updated, 'Worker profile updated');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/assign-franchise',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: assignWorkerFranchiseSchema }),
  async (req, res, next) => {
    try {
      const updated = await workerService.assignWorkerFranchise(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, updated, 'Worker assigned to franchise and territory');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ params: idParamSchema, body: updateWorkerStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await workerService.updateWorkerStatus(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, updated, 'Worker status updated');
    } catch (err) {
      next(err);
    }
  }
);

// Worker Document Management
router.get(
  '/:id/documents',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const docs = await workerService.listWorkerDocuments(req.params.id, req.user);
      sendSuccess(res, docs, 'Worker documents fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/documents/:docId',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: docParamSchema }),
  async (req, res, next) => {
    try {
      const doc = await workerService.getWorkerDocumentById(
        req.params.id,
        req.params.docId,
        req.user
      );
      sendSuccess(res, doc, 'Worker document fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/documents',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: idParamSchema }),
  uploadWorkerDoc.single('file'),
  validateWorkerDocSignature,
  validate({ body: createWorkerDocumentSchema }),
  async (req, res, next) => {
    let uploadedKey = null;
    try {
      let fileUrl = req.body.fileUrl;
      if (req.file) {
        const stored = await storageService.uploadFile({
          key: buildWorkerDocumentKey(req.file.originalname),
          buffer: req.file.buffer,
          contentType: req.file.mimetype,
        });
        uploadedKey = stored.key;
        fileUrl = stored.fileUrl;
      }
      const doc = await workerService.addWorkerDocument(
        req.params.id,
        { ...req.body, fileUrl },
        req.user,
        req.ip
      );
      sendSuccess(res, doc, 'Worker document uploaded', 201);
    } catch (err) {
      if (uploadedKey) {
        await storageService.deleteFile(uploadedKey).catch(() => {});
      }
      next(err);
    }
  }
);

router.get(
  '/:id/documents/:docId/file',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: docParamSchema }),
  async (req, res, next) => {
    try {
      const { stream, contentType } = await workerService.getWorkerDocumentFile(
        req.params.id,
        req.params.docId,
        req.user
      );
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', 'inline');
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id/documents/:docId',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: docParamSchema }),
  async (req, res, next) => {
    try {
      await workerService.deleteWorkerDocument(
        req.params.id,
        req.params.docId,
        req.user,
        req.ip
      );
      sendSuccess(res, null, 'Worker document deleted');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/documents/:docId/review',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ params: docParamSchema, body: reviewWorkerDocumentSchema }),
  async (req, res, next) => {
    try {
      const doc = await workerService.reviewWorkerDocument(
        req.params.id,
        req.params.docId,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, doc, 'Worker document reviewed');
    } catch (err) {
      next(err);
    }
  }
);

// Worker Service Management
router.post(
  '/:id/services',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: idParamSchema, body: assignWorkerServiceSchema }),
  async (req, res, next) => {
    try {
      const assignment = await workerService.assignWorkerService(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, assignment, 'Service assigned to worker', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/services/:workerServiceId',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: serviceParamSchema, body: updateWorkerServiceSchema }),
  async (req, res, next) => {
    try {
      const updated = await workerService.updateWorkerService(
        req.params.id,
        req.params.workerServiceId,
        req.body,
        req.user
      );
      sendSuccess(res, updated, 'Worker service assignment updated');
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id/services/:workerServiceId',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: serviceParamSchema }),
  async (req, res, next) => {
    try {
      await workerService.removeWorkerService(
        req.params.id,
        req.params.workerServiceId,
        req.user
      );
      sendSuccess(res, null, 'Worker service assignment removed');
    } catch (err) {
      next(err);
    }
  }
);

// Worker Availability Management
router.get(
  '/:id/availability',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const schedules = await workerService.getWorkerAvailability(req.params.id, req.user);
      sendSuccess(res, schedules, 'Worker availability fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id/availability',
  authenticate,
  requireRoles(...ALL_WORKER_ACTORS),
  validate({ params: idParamSchema, body: upsertAvailabilitySchema }),
  async (req, res, next) => {
    try {
      const schedules = await workerService.upsertWorkerAvailability(
        req.params.id,
        req.body.schedules,
        req.user
      );
      sendSuccess(res, schedules, 'Worker availability updated');
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
