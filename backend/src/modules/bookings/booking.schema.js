const { AssignmentMode, BookingStatus } = require('@prisma/client');
const { z } = require('zod');

const uuidSchema = z.string().uuid('Invalid UUID format');

const createBookingSchema = z.object({
  serviceId: uuidSchema,
  territoryId: uuidSchema,
  wardId: uuidSchema.optional(),
  workerId: uuidSchema.optional(),
  assignmentMode: z.nativeEnum(AssignmentMode).default(AssignmentMode.AUTO_ASSIGNED),
  isImmediate: z.boolean().default(false),
  scheduledStart: z.string().datetime('scheduledStart must be a valid ISO datetime'),
  scheduledEnd: z.string().datetime('scheduledEnd must be a valid ISO datetime').optional(),
  serviceAddress: z.string().min(5).max(500),
  landmark: z.string().max(250).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  requirementsNote: z.string().max(1000).optional(),
});

const updateBookingSchema = z.object({
  serviceAddress: z.string().min(5).max(500).optional(),
  landmark: z.string().max(250).optional(),
  requirementsNote: z.string().max(1000).optional(),
  scheduledStart: z.string().datetime().optional(),
  scheduledEnd: z.string().datetime().optional(),
});

const cancelBookingSchema = z.object({
  reason: z.string().min(3).max(500),
});

const assignBookingSchema = z.object({
  workerId: uuidSchema,
  note: z.string().max(500).optional(),
});

const respondAssignmentSchema = z.object({
  action: z.enum(['ACCEPT', 'REJECT']),
  note: z.string().max(500).optional(),
});

const updateBookingProgressSchema = z.object({
  status: z.enum([
    BookingStatus.ON_THE_WAY,
    BookingStatus.IN_PROGRESS,
    BookingStatus.COMPLETED,
  ]),
  finalAmount: z.coerce.number().min(0).optional(),
  note: z.string().max(500).optional(),
});

const idParamSchema = z.object({
  id: uuidSchema,
});

module.exports = {
  createBookingSchema,
  updateBookingSchema,
  cancelBookingSchema,
  assignBookingSchema,
  respondAssignmentSchema,
  updateBookingProgressSchema,
  idParamSchema,
};
