const { Router } = require('express');
const { RoleName } = require('@prisma/client');
const { authenticate, requireRoles } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const {
  createCategorySchema,
  createServiceSchema,
  idParamSchema,
  toggleStatusSchema,
  updateCategorySchema,
  updatePricingSchema,
  updateServiceSchema,
} = require('./service.schema');
const serviceService = require('./service.service');

const router = Router();

// -----------------------------------------------------------------------------
// SERVICE CATEGORIES
// -----------------------------------------------------------------------------

router.get('/categories', async (req, res, next) => {
  try {
    const { items, meta } = await serviceService.listCategories(req.query);
    sendSuccess(res, items, 'Service categories fetched', 200, meta);
  } catch (err) {
    next(err);
  }
});

router.get(
  '/categories/:id',
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const category = await serviceService.getCategoryById(req.params.id);
      sendSuccess(res, category, 'Service category fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/categories',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ body: createCategorySchema }),
  async (req, res, next) => {
    try {
      const created = await serviceService.createCategory(req.body, req.user.id, req.ip);
      sendSuccess(res, created, 'Service category created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/categories/:id',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: updateCategorySchema }),
  async (req, res, next) => {
    try {
      const updated = await serviceService.updateCategory(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Service category updated');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/categories/:id/status',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: toggleStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await serviceService.setCategoryStatus(
        req.params.id,
        req.body.isActive,
        req.user.id,
        req.ip
      );
      sendSuccess(
        res,
        updated,
        req.body.isActive ? 'Service category activated' : 'Service category deactivated'
      );
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// SERVICES & PRICING
// -----------------------------------------------------------------------------

router.get('/', async (req, res, next) => {
  try {
    const { items, meta } = await serviceService.listServices(req.query);
    sendSuccess(res, items, 'Services fetched', 200, meta);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validate({ params: idParamSchema }), async (req, res, next) => {
  try {
    const service = await serviceService.getServiceById(req.params.id);
    sendSuccess(res, service, 'Service details fetched');
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ body: createServiceSchema }),
  async (req, res, next) => {
    try {
      const created = await serviceService.createService(req.body, req.user.id, req.ip);
      sendSuccess(res, created, 'Service created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: updateServiceSchema }),
  async (req, res, next) => {
    try {
      const updated = await serviceService.updateService(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Service updated');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/pricing',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: updatePricingSchema }),
  async (req, res, next) => {
    try {
      const updated = await serviceService.updateServicePricing(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Service pricing updated');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: toggleStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await serviceService.setServiceStatus(
        req.params.id,
        req.body.isActive,
        req.user.id,
        req.ip
      );
      sendSuccess(
        res,
        updated,
        req.body.isActive ? 'Service activated' : 'Service deactivated'
      );
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
