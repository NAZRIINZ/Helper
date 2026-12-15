const { Router } = require('express');
const { RoleName } = require('@prisma/client');
const { env } = require('../../config/env');
const { authenticate, requireRoles } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { AppError } = require('../../utils/errors');
const { sendSuccess } = require('../../utils/response');
const {
  calculateCommissionSchema,
  confirmDemoPaymentSchema,
  createCommissionConfigSchema,
  createPaymentSchema,
  createPayoutSchema,
  createSettlementSchema,
  idParamSchema,
  initiateDemoPaymentSchema,
  updateCommissionConfigSchema,
  updatePaymentStatusSchema,
  updatePayoutStatusSchema,
  updateSettlementStatusSchema,
} = require('./finance.schema');
const financeService = require('./finance.service');

const router = Router();

const STAFF_AND_ADMIN = [
  RoleName.SUPER_ADMIN,
  RoleName.FRANCHISE_ADMIN,
  RoleName.FRANCHISE_STAFF,
];

function blockDemoInProduction(_req, _res, next) {
  if (process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production') {
    next(
      new AppError(
        'Demo payments are disabled in production',
        403,
        'DEMO_PAYMENTS_DISABLED'
      )
    );
    return;
  }
  next();
}

// -----------------------------------------------------------------------------
// PAYMENTS
// -----------------------------------------------------------------------------

router.get('/payments', authenticate, async (req, res, next) => {
  try {
    const { items, meta } = await financeService.listPayments(req.query, req.user);
    sendSuccess(res, items, 'Payments fetched', 200, meta);
  } catch (err) {
    next(err);
  }
});

router.get(
  '/payments/:id',
  authenticate,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const payment = await financeService.getPaymentById(req.params.id, req.user);
      sendSuccess(res, payment, 'Payment details fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/payments',
  authenticate,
  requireRoles(RoleName.CUSTOMER, ...STAFF_AND_ADMIN),
  validate({ body: createPaymentSchema }),
  async (req, res, next) => {
    try {
      const payment = await financeService.createPayment(req.body, req.user, req.ip);
      sendSuccess(res, payment, 'Payment recorded', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/payments/demo/initiate',
  blockDemoInProduction,
  authenticate,
  requireRoles(RoleName.CUSTOMER, ...STAFF_AND_ADMIN),
  validate({ body: initiateDemoPaymentSchema }),
  async (req, res, next) => {
    try {
      const payment = await financeService.initiateDemoPayment(req.body, req.user, req.ip);
      sendSuccess(res, payment, 'Demo payment initiated', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/payments/demo/confirm',
  blockDemoInProduction,
  authenticate,
  requireRoles(RoleName.CUSTOMER, ...STAFF_AND_ADMIN),
  validate({ body: confirmDemoPaymentSchema }),
  async (req, res, next) => {
    try {
      const result = await financeService.confirmDemoPayment(req.body, req.user, req.ip);
      sendSuccess(
        res,
        result,
        result.payment.status === 'CAPTURED'
          ? 'Demo payment captured successfully'
          : 'Demo payment marked as failed'
      );
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/payments/:id/status',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ params: idParamSchema, body: updatePaymentStatusSchema }),
  async (req, res, next) => {
    try {
      const payment = await financeService.updatePaymentStatus(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, payment, 'Payment status updated');
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// COMMISSIONS
// -----------------------------------------------------------------------------

router.get(
  '/commissions/config',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  async (_req, res, next) => {
    try {
      const configs = await financeService.listCommissionConfigs();
      sendSuccess(res, configs, 'Commission configurations fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/commissions/config',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ body: createCommissionConfigSchema }),
  async (req, res, next) => {
    try {
      const created = await financeService.createCommissionConfig(
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, created, 'Commission configuration created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/commissions/config/:id',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: updateCommissionConfigSchema }),
  async (req, res, next) => {
    try {
      const updated = await financeService.updateCommissionConfig(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Commission configuration updated');
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/commissions/transactions',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN, RoleName.WORKER),
  async (req, res, next) => {
    try {
      const { items, meta } = await financeService.listCommissionTransactions(
        req.query,
        req.user
      );
      sendSuccess(res, items, 'Commission transactions fetched', 200, meta);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/commissions/calculate',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ body: calculateCommissionSchema }),
  async (req, res, next) => {
    try {
      const txRecord = await financeService.calculateCommissionForBooking(
        req.body.bookingId,
        req.body.configId,
        req.user,
        req.ip
      );
      sendSuccess(res, txRecord, 'Commission calculated', 201);
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// FRANCHISE SETTLEMENTS
// -----------------------------------------------------------------------------

router.get(
  '/settlements',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  async (req, res, next) => {
    try {
      const { items, meta } = await financeService.listSettlements(req.query, req.user);
      sendSuccess(res, items, 'Franchise settlements fetched', 200, meta);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/settlements/:id',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const settlement = await financeService.getSettlementById(req.params.id, req.user);
      sendSuccess(res, settlement, 'Franchise settlement fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/settlements',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ body: createSettlementSchema }),
  async (req, res, next) => {
    try {
      const settlement = await financeService.createSettlement(
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, settlement, 'Franchise settlement created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/settlements/:id/status',
  authenticate,
  requireRoles(RoleName.SUPER_ADMIN),
  validate({ params: idParamSchema, body: updateSettlementStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await financeService.updateSettlementStatus(
        req.params.id,
        req.body,
        req.user.id,
        req.ip
      );
      sendSuccess(res, updated, 'Franchise settlement status updated');
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// WORKER PAYOUTS
// -----------------------------------------------------------------------------

router.get(
  '/payouts',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN, RoleName.WORKER),
  async (req, res, next) => {
    try {
      const { items, meta } = await financeService.listPayouts(req.query, req.user);
      sendSuccess(res, items, 'Worker payouts fetched', 200, meta);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/payouts/:id',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN, RoleName.WORKER),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const payout = await financeService.getPayoutById(req.params.id, req.user);
      sendSuccess(res, payout, 'Worker payout fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/payouts',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ body: createPayoutSchema }),
  async (req, res, next) => {
    try {
      const payout = await financeService.createPayout(req.body, req.user, req.ip);
      sendSuccess(res, payout, 'Worker payout created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/payouts/:id/status',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ params: idParamSchema, body: updatePayoutStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await financeService.updatePayoutStatus(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, updated, 'Worker payout status updated');
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
