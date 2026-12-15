const { prisma } = require('../../config/database');
const { recordAuditLog } = require('../../utils/audit');
const {
  BadRequestError,
  ConflictError,
  NotFoundError,
} = require('../../utils/errors');
const { buildPaginationMeta, parsePagination } = require('../../utils/response');

// -----------------------------------------------------------------------------
// SERVICE CATEGORIES
// -----------------------------------------------------------------------------

async function listCategories(query) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (query.isActive !== undefined) {
    where.isActive = query.isActive === 'true';
  }
  if (query.search) {
    where.OR = [
      { name: { contains: String(query.search), mode: 'insensitive' } },
      { slug: { contains: String(query.search), mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.serviceCategory.findMany({
      where,
      include: {
        _count: { select: { services: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      skip,
      take: limit,
    }),
    prisma.serviceCategory.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getCategoryById(id) {
  const category = await prisma.serviceCategory.findUnique({
    where: { id },
    include: {
      services: {
        orderBy: { name: 'asc' },
      },
    },
  });

  if (!category) {
    throw new NotFoundError('Service category not found');
  }

  return category;
}

async function createCategory(input, actorUserId, ipAddress) {
  const existing = await prisma.serviceCategory.findFirst({
    where: {
      OR: [{ slug: input.slug }, { name: input.name }],
    },
  });
  if (existing) {
    throw new ConflictError('A service category with this slug or name already exists');
  }

  const created = await prisma.serviceCategory.create({
    data: {
      slug: input.slug,
      name: input.name,
      nameMl: input.nameMl,
      description: input.description,
      descriptionMl: input.descriptionMl,
      iconName: input.iconName,
      sortOrder: input.sortOrder,
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'SERVICE_CATEGORY_CREATED',
    entityType: 'ServiceCategory',
    entityId: created.id,
    newValues: { slug: created.slug, name: created.name },
    ipAddress,
  });

  return created;
}

async function updateCategory(id, input, actorUserId, ipAddress) {
  const existing = await prisma.serviceCategory.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Service category not found');
  }

  if (input.slug || input.name) {
    const duplicate = await prisma.serviceCategory.findFirst({
      where: {
        id: { not: id },
        OR: [
          ...(input.slug ? [{ slug: input.slug }] : []),
          ...(input.name ? [{ name: input.name }] : []),
        ],
      },
    });
    if (duplicate) {
      throw new ConflictError('Another category already uses this slug or name');
    }
  }

  const updated = await prisma.serviceCategory.update({
    where: { id },
    data: {
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.nameMl !== undefined ? { nameMl: input.nameMl } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.descriptionMl !== undefined ? { descriptionMl: input.descriptionMl } : {}),
      ...(input.iconName !== undefined ? { iconName: input.iconName } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'SERVICE_CATEGORY_UPDATED',
    entityType: 'ServiceCategory',
    entityId: id,
    oldValues: { name: existing.name, slug: existing.slug },
    newValues: { name: updated.name, slug: updated.slug },
    ipAddress,
  });

  return updated;
}

async function setCategoryStatus(id, isActive, actorUserId, ipAddress) {
  const existing = await prisma.serviceCategory.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Service category not found');
  }

  const updated = await prisma.serviceCategory.update({
    where: { id },
    data: { isActive },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: isActive ? 'SERVICE_CATEGORY_ACTIVATED' : 'SERVICE_CATEGORY_DEACTIVATED',
    entityType: 'ServiceCategory',
    entityId: id,
    oldValues: { isActive: existing.isActive },
    newValues: { isActive: updated.isActive },
    ipAddress,
  });

  return updated;
}

// -----------------------------------------------------------------------------
// SERVICES & PRICING
// -----------------------------------------------------------------------------

async function listServices(query) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (query.categoryId) {
    where.categoryId = String(query.categoryId);
  }
  if (query.isActive !== undefined) {
    where.isActive = query.isActive === 'true';
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.basePrice = {};
    if (query.minPrice !== undefined) where.basePrice.gte = Number(query.minPrice);
    if (query.maxPrice !== undefined) where.basePrice.lte = Number(query.maxPrice);
  }
  if (query.search) {
    where.OR = [
      { name: { contains: String(query.search), mode: 'insensitive' } },
      { slug: { contains: String(query.search), mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.service.findMany({
      where,
      include: {
        category: {
          select: { id: true, slug: true, name: true, nameMl: true, isActive: true },
        },
        _count: { select: { workerServices: true } },
      },
      orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
      skip,
      take: limit,
    }),
    prisma.service.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getServiceById(id) {
  const service = await prisma.service.findUnique({
    where: { id },
    include: {
      category: true,
      _count: { select: { workerServices: true, bookings: true } },
    },
  });

  if (!service) {
    throw new NotFoundError('Service not found');
  }

  return service;
}

async function createService(input, actorUserId, ipAddress) {
  const category = await prisma.serviceCategory.findUnique({
    where: { id: input.categoryId },
  });
  if (!category) {
    throw new NotFoundError('Service category not found');
  }
  if (!category.isActive) {
    throw new BadRequestError('Cannot add a service to an inactive category');
  }

  const existingSlug = await prisma.service.findUnique({ where: { slug: input.slug } });
  if (existingSlug) {
    throw new ConflictError(`Service slug ${input.slug} already exists`);
  }

  const created = await prisma.service.create({
    data: {
      categoryId: input.categoryId,
      slug: input.slug,
      name: input.name,
      nameMl: input.nameMl,
      description: input.description,
      descriptionMl: input.descriptionMl,
      basePrice: input.basePrice,
      unitLabel: input.unitLabel,
      estimatedMins: input.estimatedMins,
    },
    include: {
      category: { select: { id: true, slug: true, name: true, nameMl: true } },
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'SERVICE_CREATED',
    entityType: 'Service',
    entityId: created.id,
    newValues: {
      slug: created.slug,
      categoryId: created.categoryId,
      basePrice: String(created.basePrice),
    },
    ipAddress,
  });

  return created;
}

async function updateService(id, input, actorUserId, ipAddress) {
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Service not found');
  }

  if (input.categoryId && input.categoryId !== existing.categoryId) {
    const category = await prisma.serviceCategory.findUnique({
      where: { id: input.categoryId },
    });
    if (!category) {
      throw new NotFoundError('Target service category not found');
    }
    if (!category.isActive) {
      throw new BadRequestError('Cannot assign service to an inactive category');
    }
  }

  if (input.slug && input.slug !== existing.slug) {
    const dupSlug = await prisma.service.findUnique({ where: { slug: input.slug } });
    if (dupSlug) {
      throw new ConflictError(`Service slug ${input.slug} already exists`);
    }
  }

  const updated = await prisma.service.update({
    where: { id },
    data: {
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.nameMl !== undefined ? { nameMl: input.nameMl } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.descriptionMl !== undefined ? { descriptionMl: input.descriptionMl } : {}),
      ...(input.basePrice !== undefined ? { basePrice: input.basePrice } : {}),
      ...(input.unitLabel !== undefined ? { unitLabel: input.unitLabel } : {}),
      ...(input.estimatedMins !== undefined ? { estimatedMins: input.estimatedMins } : {}),
    },
    include: {
      category: { select: { id: true, slug: true, name: true, nameMl: true } },
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'SERVICE_UPDATED',
    entityType: 'Service',
    entityId: id,
    oldValues: { name: existing.name, basePrice: String(existing.basePrice) },
    newValues: { name: updated.name, basePrice: String(updated.basePrice) },
    ipAddress,
  });

  return updated;
}

async function updateServicePricing(id, input, actorUserId, ipAddress) {
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Service not found');
  }

  const updated = await prisma.service.update({
    where: { id },
    data: {
      basePrice: input.basePrice,
      ...(input.unitLabel !== undefined ? { unitLabel: input.unitLabel } : {}),
    },
    include: {
      category: { select: { id: true, slug: true, name: true } },
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'SERVICE_PRICING_UPDATED',
    entityType: 'Service',
    entityId: id,
    oldValues: { basePrice: String(existing.basePrice), unitLabel: existing.unitLabel },
    newValues: { basePrice: String(updated.basePrice), unitLabel: updated.unitLabel },
    ipAddress,
  });

  return updated;
}

async function setServiceStatus(id, isActive, actorUserId, ipAddress) {
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Service not found');
  }

  const updated = await prisma.service.update({
    where: { id },
    data: { isActive },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: isActive ? 'SERVICE_ACTIVATED' : 'SERVICE_DEACTIVATED',
    entityType: 'Service',
    entityId: id,
    oldValues: { isActive: existing.isActive },
    newValues: { isActive: updated.isActive },
    ipAddress,
  });

  return updated;
}

module.exports = {
  listCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  setCategoryStatus,
  listServices,
  getServiceById,
  createService,
  updateService,
  updateServicePricing,
  setServiceStatus,
};
