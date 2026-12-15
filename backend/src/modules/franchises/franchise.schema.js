const { Language, VerificationStatus } = require('@prisma/client');
const { z } = require('zod');

const uuidSchema = z.string().uuid('Invalid UUID format');
const indianPhoneRegex = /^(\+91)?[6-9]\d{9}$/;

const ownerInputSchema = z.object({
  phone: z.string().regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number'),
  fullName: z.string().min(2).max(150),
  email: z.string().email().max(255).optional(),
  password: z.string().min(6).max(100).optional(),
  preferredLanguage: z.nativeEnum(Language).optional(),
});

const createFranchiseSchema = z
  .object({
    franchiseCode: z.string().min(3).max(30),
    businessName: z.string().min(2).max(180),
    territoryId: uuidSchema,
    ownerUserId: uuidSchema.optional(),
    owner: ownerInputSchema.optional(),
    contactPhone: z.string().regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number'),
    contactEmail: z.string().email().max(255).optional(),
    officeAddress: z.string().min(5).max(500),
    gstNumber: z.string().max(20).optional(),
    agreementNumber: z.string().max(50).optional(),
    agreementFeePaid: z.coerce.number().min(0).optional(),
    agreementStart: z.string().datetime().optional(),
    agreementEnd: z.string().datetime().optional(),
    status: z.nativeEnum(VerificationStatus).optional(),
  })
  .refine((data) => Boolean(data.ownerUserId || data.owner), {
    message: 'Either ownerUserId or owner details must be provided',
  });

const updateFranchiseSchema = z.object({
  businessName: z.string().min(2).max(180).optional(),
  territoryId: uuidSchema.optional(),
  contactPhone: z
    .string()
    .regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number')
    .optional(),
  contactEmail: z.string().email().max(255).optional(),
  officeAddress: z.string().min(5).max(500).optional(),
  gstNumber: z.string().max(20).optional(),
  agreementNumber: z.string().max(50).optional(),
  agreementFeePaid: z.coerce.number().min(0).optional(),
  agreementStart: z.string().datetime().optional(),
  agreementEnd: z.string().datetime().optional(),
});

const updateFranchiseStatusSchema = z
  .object({
    status: z.nativeEnum(VerificationStatus).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.status !== undefined || data.isActive !== undefined, {
    message: 'At least one of status or isActive must be provided',
  });

const addFranchiseStaffSchema = z
  .object({
    userId: uuidSchema.optional(),
    user: ownerInputSchema.optional(),
    designation: z.string().min(2).max(80),
  })
  .refine((data) => Boolean(data.userId || data.user), {
    message: 'Either userId or user details must be provided',
  });

const updateFranchiseStaffSchema = z
  .object({
    designation: z.string().min(2).max(80).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.designation !== undefined || data.isActive !== undefined, {
    message: 'At least one of designation or isActive must be provided',
  });

const idParamSchema = z.object({
  id: uuidSchema,
});

const staffParamSchema = z.object({
  id: uuidSchema,
  staffId: uuidSchema,
});

module.exports = {
  createFranchiseSchema,
  updateFranchiseSchema,
  updateFranchiseStatusSchema,
  addFranchiseStaffSchema,
  updateFranchiseStaffSchema,
  idParamSchema,
  staffParamSchema,
};
