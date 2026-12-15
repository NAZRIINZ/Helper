const { Router } = require('express');
const { RoleName } = require('@prisma/client');
const { authenticate, requireRoles } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const {
  assignBookingSchema,
  cancelBookingSchema,
  createBookingSchema,
  idParamSchema,
  respondAssignmentSchema,
  updateBookingProgressSchema,
  updateBookingSchema,
} = require('./booking.schema');
const bookingService = require('./booking.service');

const router = Router();

const STAFF_AND_ADMIN = [
  RoleName.SUPER_ADMIN,
  RoleName.FRANCHISE_ADMIN,
  RoleName.FRANCHISE_STAFF,
];

router.post(
  '/',
  authenticate,
  requireRoles(RoleName.CUSTOMER),
  validate({ body: createBookingSchema }),
  async (req, res, next) => {
    try {
      const booking = await bookingService.createBooking(req.body, req.user, req.ip);
      sendSuccess(res, booking, 'Booking created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', authenticate, async (req, res, next) => {
  try {
    const { items, meta } = await bookingService.listBookings(req.query, req.user);
    sendSuccess(res, items, 'Bookings fetched', 200, meta);
  } catch (err) {
    next(err);
  }
});

router.get(
  '/:id',
  authenticate,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const booking = await bookingService.getBookingById(req.params.id, req.user);
      sendSuccess(res, booking, 'Booking details fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  authenticate,
  requireRoles(RoleName.CUSTOMER, ...STAFF_AND_ADMIN),
  validate({ params: idParamSchema, body: updateBookingSchema }),
  async (req, res, next) => {
    try {
      const updated = await bookingService.updateBooking(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, updated, 'Booking updated');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/cancel',
  authenticate,
  requireRoles(RoleName.CUSTOMER, ...STAFF_AND_ADMIN),
  validate({ params: idParamSchema, body: cancelBookingSchema }),
  async (req, res, next) => {
    try {
      const cancelled = await bookingService.cancelBooking(
        req.params.id,
        req.body.reason,
        req.user,
        req.ip
      );
      sendSuccess(res, cancelled, 'Booking cancelled');
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/eligible-workers',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const workers = await bookingService.findEligibleWorkers(req.params.id, req.user);
      sendSuccess(res, workers, 'Eligible workers fetched');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/assign',
  authenticate,
  requireRoles(...STAFF_AND_ADMIN),
  validate({ params: idParamSchema, body: assignBookingSchema }),
  async (req, res, next) => {
    try {
      const assigned = await bookingService.assignWorkerToBooking(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, assigned, 'Worker assigned to booking');
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/assignment/respond',
  authenticate,
  requireRoles(RoleName.WORKER),
  validate({ params: idParamSchema, body: respondAssignmentSchema }),
  async (req, res, next) => {
    try {
      const booking = await bookingService.respondToAssignment(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, booking, `Assignment ${req.body.action.toLowerCase()}ed`);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/progress',
  authenticate,
  requireRoles(RoleName.WORKER),
  validate({ params: idParamSchema, body: updateBookingProgressSchema }),
  async (req, res, next) => {
    try {
      const booking = await bookingService.updateWorkerProgress(
        req.params.id,
        req.body,
        req.user,
        req.ip
      );
      sendSuccess(res, booking, 'Booking progress updated');
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/history',
  authenticate,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const history = await bookingService.getBookingHistory(req.params.id, req.user);
      sendSuccess(res, history, 'Booking status history fetched');
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
