const { Router } = require('express');
const { RoleName } = require('@prisma/client');
const {
  authenticate,
  requirePermissions,
  requireRoles,
  requireTerritoryScope,
} = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const {
  createLocalBodySchema,
  createTerritorySchema,
  idParamSchema,
  toggleTerritoryStatusSchema,
  updateTerritorySchema,
} = require('./territory.schema');
const territoryService = require('./territory.service');

const router = Router();

// Geography lookup endpoints (public read for location selection)
router.get('/districts', async (req, res, next) => {
  try {
    const { items, meta } = await territoryService.listDistricts(req.query);
    sendSuccess(res, items, 'Districts fetched', 200, meta);
  } catch (err) {
    next(err);
  }
});

router.get('/local-bodies', async (req, res, next) => {
  try {
    const { items, meta } = await territoryService.listLocalBodies(req.query);
    sendSuccess(res, items, 'Local bodies fetched', 200, meta);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/local-bodies',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  requirePermissions('territory:manage'),
  validate({ body: createLocalBodySchema }),
  async (req, res, next) => {
    try {
      const created = await territoryService.createLocalBody(req.body, req.user.id, req.ip);
      sendSuccess(res, created, 'Local body created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/local-bodies/:id/wards',
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const wards = await territoryService.listLocalBodyWards(req.params.id, req.query);
      sendSuccess(res, wards, 'Wards fetched');
    } catch (err) {
      next(err);
    }
  }
);

// Territory CRUD endpoints
router.get(
  '/',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN, RoleName.FRANCHISE_ADMIN, RoleName.FRANCHISE_STAFF),
  async (req, res, next) => {
    try {
      const query = { ...req.query };
      if (req.user.role !== RoleName.SUPER_ADMIN) {
        const territory = req.user.territoryId
          ? [await territoryService.getTerritoryById(req.user.territoryId)]
          : [];
        return sendSuccess(res, territory, 'Territories fetched', 200, {
          page: 1,
          limit: 20,
          total: territory.length,
          totalPages: 1,
        });
      }
      const { items, meta } = await territoryService.listTerritories(query);
      sendSuccess(res, items, 'Territories fetched', 200, meta);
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
  requireTerritoryScope((req) => req.params.id),
  async (req, res, next) => {
    try {
      const territory = await territoryService.getTerritoryById(req.params.id);
      sendSuccess(res, territory, 'Territory details fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  requirePermissions('territory:manage'),
  validate({ body: createTerritorySchema }),
  async (req, res, next) => {
    try {
      const created = await territoryService.createTerritory(req.body, req.user.id, req.ip);
      sendSuccess(res, created, 'Territory created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  requirePermissions('territory:manage'),
  validate({ params: idParamSchema, body: updateTerritorySchema }),
  async (req, res, next) => {
    try {
      const updated = await territoryService.updateTerritory(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Territory updated');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  requirePermissions('territory:manage'),
  validate({ params: idParamSchema, body: toggleTerritoryStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await territoryService.setTerritoryStatus(
        req.params.id,
        req.body.isActive,
        req.user.id,
        req.ip
      );
      sendSuccess(
        res,
        updated,
        req.body.isActive ? 'Territory activated' : 'Territory deactivated'
      );
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
