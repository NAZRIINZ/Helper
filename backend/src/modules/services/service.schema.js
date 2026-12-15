const { z } = require('zod');

const uuidSchema = z.string().uuid('Invalid UUID format');

const createCategorySchema = z.object({
  slug: z.string().min(2).max(80),
  name: z.string().min(2).max(120),
  nameMl: z.string().max(150).optional(),
  description: z.string().max(1000).optional(),
  descriptionMl: z.string().max(1000).optional(),
  iconName: z.string().max(60).optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

const updateCategorySchema = z.object({
  slug: z.string().min(2).max(80).optional(),
  name: z.string().min(2).max(120).optional(),
  nameMl: z.string().max(150).optional(),
  description: z.string().max(1000).optional(),
  descriptionMl: z.string().max(1000).optional(),
  iconName: z.string().max(60).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
});

const createServiceSchema = z.object({
  categoryId: uuidSchema,
  slug: z.string().min(2).max(100),
  name: z.string().min(2).max(150),
  nameMl: z.string().max(200).optional(),
  description: z.string().max(1000).optional(),
  descriptionMl: z.string().max(1000).optional(),
  basePrice: z.coerce.number().min(0, 'basePrice must be non-negative'),
  unitLabel: z.string().min(1).max(40).default('per visit'),
  estimatedMins: z.coerce.number().int().min(5).max(1440).default(60),
});

const updateServiceSchema = z.object({
  categoryId: uuidSchema.optional(),
  slug: z.string().min(2).max(100).optional(),
  name: z.string().min(2).max(150).optional(),
  nameMl: z.string().max(200).optional(),
  description: z.string().max(1000).optional(),
  descriptionMl: z.string().max(1000).optional(),
  basePrice: z.coerce.number().min(0, 'basePrice must be non-negative').optional(),
  unitLabel: z.string().min(1).max(40).optional(),
  estimatedMins: z.coerce.number().int().min(5).max(1440).optional(),
});

const updatePricingSchema = z.object({
  basePrice: z.coerce.number().min(0, 'basePrice must be non-negative'),
  unitLabel: z.string().min(1).max(40).optional(),
});

const toggleStatusSchema = z.object({
  isActive: z.boolean(),
});

const idParamSchema = z.object({
  id: uuidSchema,
});

module.exports = {
  createCategorySchema,
  updateCategorySchema,
  createServiceSchema,
  updateServiceSchema,
  updatePricingSchema,
  toggleStatusSchema,
  idParamSchema,
};
