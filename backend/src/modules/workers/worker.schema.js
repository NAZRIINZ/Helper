const {
  DayOfWeek,
  DocumentType,
  Language,
  VerificationStatus,
} = require('@prisma/client');
const { z } = require('zod');

const uuidSchema = z.string().uuid('Invalid UUID format');
const indianPhoneRegex = /^(\+91)?[6-9]\d{9}$/;
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const registerWorkerSchema = z
  .object({
    userId: uuidSchema.optional(),
    user: z
      .object({
        phone: z.string().regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number'),
        fullName: z.string().min(2).max(150),
        email: z.string().email().max(255).optional(),
        preferredLanguage: z.nativeEnum(Language).optional(),
      })
      .optional(),
    franchiseId: uuidSchema.optional(),
    territoryId: uuidSchema.optional(),
    bio: z.string().max(1000).optional(),
    experienceYears: z.coerce.number().int().min(0).max(70).default(0),
    baseAddress: z.string().max(500).optional(),
    serviceRadiusKm: z.coerce.number().int().min(1).max(100).default(10),
    whatsappNumber: z
      .string()
      .regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number')
      .optional(),
  })
  .refine((data) => Boolean(data.userId || data.user), {
    message: 'Either userId or user details must be provided',
  });

const updateWorkerSchema = z.object({
  bio: z.string().max(1000).optional(),
  experienceYears: z.coerce.number().int().min(0).max(70).optional(),
  baseAddress: z.string().max(500).optional(),
  serviceRadiusKm: z.coerce.number().int().min(1).max(100).optional(),
  whatsappNumber: z
    .string()
    .regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number')
    .optional(),
  isAvailableNow: z.boolean().optional(),
  bankAccountName: z.string().max(120).optional(),
  bankAccountNumber: z.string().max(40).optional(),
  bankIfsc: z.string().max(20).optional(),
  upiId: z.string().max(80).optional(),
});

const assignWorkerFranchiseSchema = z.object({
  franchiseId: uuidSchema,
  territoryId: uuidSchema.optional(),
});

const updateWorkerStatusSchema = z
  .object({
    verificationStatus: z.nativeEnum(VerificationStatus).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.verificationStatus !== undefined || data.isActive !== undefined, {
    message: 'At least one of verificationStatus or isActive must be provided',
  });

const createWorkerDocumentSchema = z.object({
  documentType: z.nativeEnum(DocumentType),
  documentNumber: z.string().max(80).optional(),
  fileUrl: z.string().min(1).max(500).optional(),
});

const reviewWorkerDocumentSchema = z.object({
  status: z.enum([
    VerificationStatus.UNDER_REVIEW,
    VerificationStatus.APPROVED,
    VerificationStatus.REJECTED,
  ]),
  verificationNote: z.string().max(500).optional(),
});

const assignWorkerServiceSchema = z.object({
  serviceId: uuidSchema,
  customPrice: z.coerce.number().positive().optional(),
});

const updateWorkerServiceSchema = z
  .object({
    customPrice: z.coerce.number().positive().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.customPrice !== undefined || data.isActive !== undefined, {
    message: 'At least one of customPrice or isActive must be provided',
  });

const availabilitySlotSchema = z
  .object({
    dayOfWeek: z.nativeEnum(DayOfWeek),
    startTime: z.string().regex(timeRegex, 'startTime must be HH:mm (24h)'),
    endTime: z.string().regex(timeRegex, 'endTime must be HH:mm (24h)'),
    isEnabled: z.boolean().default(true),
  })
  .refine((slot) => slot.startTime < slot.endTime, {
    message: 'startTime must be strictly earlier than endTime',
  });

const upsertAvailabilitySchema = z.object({
  schedules: z.array(availabilitySlotSchema).min(1).max(7),
});

const idParamSchema = z.object({
  id: uuidSchema,
});

const docParamSchema = z.object({
  id: uuidSchema,
  docId: uuidSchema,
});

const serviceParamSchema = z.object({
  id: uuidSchema,
  workerServiceId: uuidSchema,
});

module.exports = {
  registerWorkerSchema,
  updateWorkerSchema,
  assignWorkerFranchiseSchema,
  updateWorkerStatusSchema,
  createWorkerDocumentSchema,
  reviewWorkerDocumentSchema,
  assignWorkerServiceSchema,
  updateWorkerServiceSchema,
  upsertAvailabilitySchema,
  idParamSchema,
  docParamSchema,
  serviceParamSchema,
};
