const { Router } = require('express');
const { RoleName } = require('@prisma/client');
const { authenticate, requireRoles } = require('../../middleware/auth');
const { sendSuccess } = require('../../utils/response');
const dashboardService = require('./dashboard.service');

const router = Router();

router.get(
  '/super-admin',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  async (req, res, next) => {
    try {
      const data = await dashboardService.getSuperAdminDashboard(req.query);
      sendSuccess(res, data, 'Super Admin dashboard fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/franchise',
  authenticate,
  requireRoles(RoleName.FRANCHISE_ADMIN, RoleName.FRANCHISE_STAFF),
  async (req, res, next) => {
    try {
      const data = await dashboardService.getFranchiseDashboard(req.query, req.user);
      sendSuccess(res, data, 'Franchise dashboard fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/worker',
  authenticate,
  requireRoles(RoleName.WORKER),
  async (req, res, next) => {
    try {
      const data = await dashboardService.getWorkerDashboard(req.query, req.user);
      sendSuccess(res, data, 'Worker dashboard fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/customer',
  authenticate,
  requireRoles(RoleName.CUSTOMER),
  async (req, res, next) => {
    try {
      const data = await dashboardService.getCustomerDashboard(req.query, req.user);
      sendSuccess(res, data, 'Customer dashboard fetched');
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
