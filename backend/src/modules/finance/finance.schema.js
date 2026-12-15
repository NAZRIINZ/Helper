const {
  PaymentMethod,
  PaymentStatus,
  PayoutStatus,
  SettlementStatus,
} = require('@prisma/client');
const { z } = require('zod');

const uuidSchema = z.string().uuid('Invalid UUID format');

const createPaymentSchema = z.object({
  bookingId: uuidSchema,
  method: z.nativeEnum(PaymentMethod),
  grossAmount: z.coerce.number().positive('grossAmount must be positive'),
  taxAmount: z.coerce.number().min(0).default(0),
  gatewayFee: z.coerce.number().min(0).default(0),
  gatewayOrderId: z.string().max(100).optional(),
  gatewayPaymentId: z.string().max(100).optional(),
  gatewaySignature: z.string().max(500).optional(),
  markCaptured: z.boolean().default(false),
});

const updatePaymentStatusSchema = z.object({
  status: z.nativeEnum(PaymentStatus),
  gatewayPaymentId: z.string().max(100).optional(),
  gatewaySignature: z.string().max(500).optional(),
  refundAmount: z.coerce.number().min(0).optional(),
  refundReason: z.string().max(500).optional(),
});

const createCommissionConfigSchema = z.object({
  name: z.string().min(2).max(80),
  workerPercent: z.coerce.number().min(0).max(100),
  franchisePercent: z.coerce.number().min(0).max(100),
  platformPercent: z.coerce.number().min(0).max(100),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
  gatewayFeePercent: z.coerce.number().min(0).max(100).default(0),
  isDefault: z.boolean().default(false),
});

const updateCommissionConfigSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  workerPercent: z.coerce.number().min(0).max(100).optional(),
  franchisePercent: z.coerce.number().min(0).max(100).optional(),
  platformPercent: z.coerce.number().min(0).max(100).optional(),
  taxPercent: z.coerce.number().min(0).max(100).optional(),
  gatewayFeePercent: z.coerce.number().min(0).max(100).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const calculateCommissionSchema = z.object({
  bookingId: uuidSchema,
  configId: uuidSchema.optional(),
});

const createSettlementSchema = z.object({
  franchiseId: uuidSchema,
  periodStart: z.string().datetime('periodStart must be a valid ISO datetime'),
  periodEnd: z.string().datetime('periodEnd must be a valid ISO datetime'),
});

const updateSettlementStatusSchema = z.object({
  status: z.nativeEnum(SettlementStatus),
  referenceNo: z.string().max(100).optional(),
});

const createPayoutSchema = z.object({
  workerId: uuidSchema,
  note: z.string().max(500).optional(),
});

const updatePayoutStatusSchema = z.object({
  status: z.nativeEnum(PayoutStatus),
  referenceNo: z.string().max(100).optional(),
  note: z.string().max(500).optional(),
});

const idParamSchema = z.object({
  id: uuidSchema,
});

const initiateDemoPaymentSchema = z.object({
  bookingId: uuidSchema,
  demoChannel: z.enum(['UPI_DEMO', 'CARD_DEMO', 'CASH']).default('UPI_DEMO'),
});

const confirmDemoPaymentSchema = z.object({
  paymentId: uuidSchema,
  outcome: z.enum(['SUCCESS', 'FAIL']).default('SUCCESS'),
});

module.exports = {
  createPaymentSchema,
  updatePaymentStatusSchema,
  initiateDemoPaymentSchema,
  confirmDemoPaymentSchema,
  createCommissionConfigSchema,
  updateCommissionConfigSchema,
  calculateCommissionSchema,
  createSettlementSchema,
  updateSettlementStatusSchema,
  createPayoutSchema,
  updatePayoutStatusSchema,
  idParamSchema,
};
