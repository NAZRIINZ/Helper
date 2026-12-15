const { Router } = require('express');
const { RoleName } = require('@prisma/client');
const {
  authenticate,
  requirePermissions,
  requireRoles,
} = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { ForbiddenError, UnauthorizedError } = require('../../utils/errors');
const { sendSuccess } = require('../../utils/response');
const {
  addFranchiseStaffSchema,
  createFranchiseSchema,
  idParamSchema,
  staffParamSchema,
  updateFranchiseSchema,
  updateFranchiseStaffSchema,
  updateFranchiseStatusSchema,
} = require('./franchise.schema');
const franchiseService = require('./franchise.service');

const router = Router();

function requireOwnFranchise(req, _res, next) {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (req.user.role === RoleName.SUPER_ADMIN) {
    next();
    return;
  }
  if (!req.user.franchiseId || req.user.franchiseId !== req.params.id) {
    next(new ForbiddenError('Access denied: cannot access another franchise'));
    return;
  }
  next();
}

router.get(
  '/',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN, RoleName.FRANCHISE_ADMIN, RoleName.FRANCHISE_STAFF),
  async (req, res, next) => {
    try {
      const { items, meta } = await franchiseService.listFranchises(req.query, req.user);
      sendSuccess(res, items, 'Franchises fetched', 200, meta);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN, RoleName.FRANCHISE_ADMIN, RoleName.FRANCHISE_STAFF),
  validate({ params: idParamSchema }),
  requireOwnFranchise,
  async (req, res, next) => {
    try {
      const franchise = await franchiseService.getFranchiseById(req.params.id);
      sendSuccess(res, franchise, 'Franchise details fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  requirePermissions('franchise:manage'),
  validate({ body: createFranchiseSchema }),
  async (req, res, next) => {
    try {
      const created = await franchiseService.createFranchise(req.body, req.user.id, req.ip);
      sendSuccess(res, created, 'Franchise created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN, RoleName.FRANCHISE_ADMIN),
  validate({ params: idParamSchema, body: updateFranchiseSchema }),
  requireOwnFranchise,
  async (req, res, next) => {
    try {
      const updated = await franchiseService.updateFranchise(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, updated, 'Franchise updated');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  requirePermissions('franchise:manage'),
  validate({ params: idParamSchema, body: updateFranchiseStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await franchiseService.updateFranchiseStatus(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Franchise status updated');
    } catch (err) {
      next(err);
    }
  }
);

// Franchise Staff Management
router.get(
  '/:id/staff',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN, RoleName.FRANCHISE_ADMIN, RoleName.FRANCHISE_STAFF),
  validate({ params: idParamSchema }),
  requireOwnFranchise,
  async (req, res, next) => {
    try {
      const staff = await franchiseService.listFranchiseStaff(req.params.id);
      sendSuccess(res, staff, 'Franchise staff fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/staff',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN, RoleName.FRANCHISE_ADMIN),
  validate({ params: idParamSchema, body: addFranchiseStaffSchema }),
  requireOwnFranchise,
  async (req, res, next) => {
    try {
      const staffMember = await franchiseService.addFranchiseStaff(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, staffMember, 'Franchise staff added', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/staff/:staffId',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN, RoleName.FRANCHISE_ADMIN),
  validate({ params: staffParamSchema, body: updateFranchiseStaffSchema }),
  requireOwnFranchise,
  async (req, res, next) => {
    try {
      const updated = await franchiseService.updateFranchiseStaff(
        req.params.id,
        req.params.staffId,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Franchise staff updated');
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
