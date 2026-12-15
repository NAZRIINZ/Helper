const { LocalBodyType } = require('@prisma/client');
const { z } = require('zod');

const uuidSchema = z.string().uuid('Invalid UUID format');

const createLocalBodySchema = z.object({
  districtId: uuidSchema,
  type: z.nativeEnum(LocalBodyType),
  code: z.string().min(3).max(30),
  name: z.string().min(2).max(150),
  nameMl: z.string().max(200).optional(),
  totalWards: z.coerce.number().int().min(1).max(200).default(1),
  blockName: z.string().max(120).optional(),
  talukName: z.string().max(120).optional(),
  grade: z.string().max(30).optional(),
  pinCode: z.string().max(10).optional(),
});

const createTerritorySchema = z.object({
  code: z.string().min(3).max(40),
  name: z.string().min(2).max(150),
  districtId: uuidSchema.optional(),
  localBodyId: uuidSchema,
  wardRange: z.string().max(50).optional(),
  wardIds: z.array(uuidSchema).optional(),
});

const updateTerritorySchema = z.object({
  name: z.string().min(2).max(150).optional(),
  wardRange: z.string().max(50).optional(),
  wardIds: z.array(uuidSchema).optional(),
});

const toggleTerritoryStatusSchema = z.object({
  isActive: z.boolean(),
});

const idParamSchema = z.object({
  id: uuidSchema,
});

module.exports = {
  createLocalBodySchema,
  createTerritorySchema,
  updateTerritorySchema,
  toggleTerritoryStatusSchema,
  idParamSchema,
};
