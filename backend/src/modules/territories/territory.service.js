const { LocalBodyType } = require('@prisma/client');
const { prisma } = require('../../config/database');
const { recordAuditLog } = require('../../utils/audit');
const {
  BadRequestError,
  ConflictError,
  NotFoundError,
} = require('../../utils/errors');
const { buildPaginationMeta, parsePagination } = require('../../utils/response');

async function listDistricts(query) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (query.isActive !== undefined) {
    where.isActive = query.isActive === 'true';
  }
  if (query.search) {
    where.OR = [
      { name: { contains: String(query.search), mode: 'insensitive' } },
      { code: { contains: String(query.search), mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.district.findMany({
      where,
      orderBy: { code: 'asc' },
      skip,
      take: limit,
    }),
    prisma.district.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function listLocalBodies(query) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (query.districtId) {
    where.districtId = String(query.districtId);
  }
  if (query.type) {
    where.type = String(query.type);
  }
  if (query.isActive !== undefined) {
    where.isActive = query.isActive === 'true';
  }
  if (query.search) {
    where.OR = [
      { name: { contains: String(query.search), mode: 'insensitive' } },
      { code: { contains: String(query.search), mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.localBody.findMany({
      where,
      include: {
        district: { select: { id: true, code: true, name: true, nameMl: true } },
        panchayat: true,
        municipality: true,
        corporation: true,
      },
      orderBy: { name: 'asc' },
      skip,
      take: limit,
    }),
    prisma.localBody.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function createLocalBody(input, actorUserId, ipAddress) {
  const district = await prisma.district.findUnique({ where: { id: input.districtId } });
  if (!district) {
    throw new NotFoundError('District not found');
  }

  const existing = await prisma.localBody.findFirst({
    where: {
      OR: [
        { code: input.code },
        { districtId: input.districtId, name: input.name, type: input.type },
      ],
    },
  });
  if (existing) {
    throw new ConflictError('Local body with this code or name/type in district already exists');
  }

  const created = await prisma.$transaction(async (tx) => {
    const localBodyData = {
      districtId: input.districtId,
      type: input.type,
      code: input.code,
      name: input.name,
      nameMl: input.nameMl,
      totalWards: input.totalWards,
    };

    if (input.type === LocalBodyType.GRAMA_PANCHAYAT) {
      localBodyData.panchayat = {
        create: {
          blockName: input.blockName,
          talukName: input.talukName,
          pinCode: input.pinCode,
        },
      };
    } else if (input.type === LocalBodyType.MUNICIPALITY) {
      localBodyData.municipality = {
        create: {
          grade: input.grade,
          pinCode: input.pinCode,
        },
      };
    } else if (input.type === LocalBodyType.CORPORATION) {
      localBodyData.corporation = {
        create: {
          pinCode: input.pinCode,
        },
      };
    }

    const lb = await tx.localBody.create({
      data: localBodyData,
      include: {
        district: { select: { id: true, code: true, name: true } },
        panchayat: true,
        municipality: true,
        corporation: true,
      },
    });

    const wardsPayload = [];
    for (let w = 1; w <= input.totalWards; w++) {
      wardsPayload.push({
        localBodyId: lb.id,
        wardNumber: w,
        name: `Ward ${w}`,
        nameMl: `വാർഡ് ${w}`,
      });
    }
    await tx.ward.createMany({ data: wardsPayload });

    return lb;
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'LOCAL_BODY_CREATED',
    entityType: 'LocalBody',
    entityId: created.id,
    newValues: { code: created.code, name: created.name, type: created.type },
    ipAddress,
  });

  return created;
}

async function listLocalBodyWards(localBodyId, query) {
  const lb = await prisma.localBody.findUnique({ where: { id: localBodyId } });
  if (!lb) {
    throw new NotFoundError('Local body not found');
  }

  const where = { localBodyId };
  if (query.unassignedOnly === 'true') {
    where.territoryId = null;
  }

  return prisma.ward.findMany({
    where,
    include: {
      territory: { select: { id: true, code: true, name: true } },
    },
    orderBy: { wardNumber: 'asc' },
  });
}

async function validateAndResolveWardIds(tx, localBody, wardIds, currentTerritoryId = null) {
  const uniqueWardIds = wardIds ? [...new Set(wardIds)] : [];

  if (localBody.type === LocalBodyType.GRAMA_PANCHAYAT) {
    const existingTerritory = await tx.territory.findFirst({
      where: {
        localBodyId: localBody.id,
        ...(currentTerritoryId ? { id: { not: currentTerritoryId } } : {}),
      },
    });
    if (existingTerritory) {
      throw new ConflictError(
        'A Grama Panchayat can have only one exclusive territory'
      );
    }

    const allWards = await tx.ward.findMany({
      where: { localBodyId: localBody.id },
      orderBy: { wardNumber: 'asc' },
    });

    if (uniqueWardIds.length > 0) {
      const validIds = new Set(allWards.map((w) => w.id));
      const invalid = uniqueWardIds.filter((id) => !validIds.has(id));
      if (invalid.length > 0) {
        throw new BadRequestError('One or more wards do not belong to this Grama Panchayat');
      }
      return uniqueWardIds;
    }

    return allWards.map((w) => w.id);
  }

  if (localBody.type === LocalBodyType.MUNICIPALITY) {
    if (uniqueWardIds.length < 1 || uniqueWardIds.length > 5) {
      throw new BadRequestError(
        'A Municipality territory must be assigned between 1 and 5 wards'
      );
    }
  } else if (localBody.type === LocalBodyType.CORPORATION) {
    if (uniqueWardIds.length !== 1) {
      throw new BadRequestError(
        'A Corporation territory must be assigned exactly 1 ward'
      );
    }
  }

  const wards = await tx.ward.findMany({
    where: { id: { in: uniqueWardIds } },
  });

  if (wards.length !== uniqueWardIds.length) {
    throw new NotFoundError('One or more specified wards were not found');
  }

  for (const w of wards) {
    if (w.localBodyId !== localBody.id) {
      throw new BadRequestError(
        `Ward ${w.wardNumber} does not belong to local body ${localBody.name}`
      );
    }
    if (w.territoryId && w.territoryId !== currentTerritoryId) {
      throw new ConflictError(
        `Ward ${w.wardNumber} is already assigned to another territory`
      );
    }
  }

  return uniqueWardIds;
}

async function listTerritories(query) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (query.districtId) {
    where.districtId = String(query.districtId);
  }
  if (query.localBodyId) {
    where.localBodyId = String(query.localBodyId);
  }
  if (query.localBodyType) {
    where.localBodyType = String(query.localBodyType);
  }
  if (query.isActive !== undefined) {
    where.isActive = query.isActive === 'true';
  }
  if (query.unassignedOnly === 'true') {
    where.franchise = null;
  }
  if (query.search) {
    where.OR = [
      { name: { contains: String(query.search), mode: 'insensitive' } },
      { code: { contains: String(query.search), mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.territory.findMany({
      where,
      include: {
        district: { select: { id: true, code: true, name: true, nameMl: true } },
        localBody: { select: { id: true, code: true, name: true, type: true } },
        franchise: { select: { id: true, franchiseCode: true, businessName: true, status: true } },
        _count: { select: { wards: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.territory.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getTerritoryById(id) {
  const territory = await prisma.territory.findUnique({
    where: { id },
    include: {
      district: true,
      localBody: {
        include: { panchayat: true, municipality: true, corporation: true },
      },
      wards: { orderBy: { wardNumber: 'asc' } },
      franchise: {
        select: {
          id: true,
          franchiseCode: true,
          businessName: true,
          status: true,
          isActive: true,
        },
      },
    },
  });

  if (!territory) {
    throw new NotFoundError('Territory not found');
  }

  return territory;
}

async function createTerritory(input, actorUserId, ipAddress) {
  const localBody = await prisma.localBody.findUnique({
    where: { id: input.localBodyId },
  });
  if (!localBody) {
    throw new NotFoundError('Local body not found');
  }

  if (input.districtId && input.districtId !== localBody.districtId) {
    throw new BadRequestError('districtId does not match the local body district');
  }

  const existingCode = await prisma.territory.findUnique({
    where: { code: input.code },
  });
  if (existingCode) {
    throw new ConflictError(`Territory code ${input.code} already exists`);
  }

  const created = await prisma.$transaction(async (tx) => {
    const resolvedWardIds = await validateAndResolveWardIds(tx, localBody, input.wardIds);

    const territory = await tx.territory.create({
      data: {
        code: input.code,
        name: input.name,
        districtId: localBody.districtId,
        localBodyId: localBody.id,
        localBodyType: localBody.type,
        wardRange:
          input.wardRange ??
          (localBody.type === LocalBodyType.GRAMA_PANCHAYAT ? 'ALL' : undefined),
      },
    });

    if (resolvedWardIds.length > 0) {
      await tx.ward.updateMany({
        where: { id: { in: resolvedWardIds } },
        data: { territoryId: territory.id },
      });
    }

    return tx.territory.findUnique({
      where: { id: territory.id },
      include: {
        district: { select: { id: true, code: true, name: true } },
        localBody: { select: { id: true, code: true, name: true, type: true } },
        wards: { orderBy: { wardNumber: 'asc' } },
      },
    });
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'TERRITORY_CREATED',
    entityType: 'Territory',
    entityId: created.id,
    newValues: {
      code: created.code,
      localBodyId: created.localBodyId,
      wardCount: created.wards.length,
    },
    ipAddress,
  });

  return created;
}

async function updateTerritory(id, input, actorUserId, ipAddress) {
  const existing = await prisma.territory.findUnique({
    where: { id },
    include: { localBody: true, wards: true },
  });
  if (!existing) {
    throw new NotFoundError('Territory not found');
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.wardIds !== undefined) {
      const resolvedWardIds = await validateAndResolveWardIds(
        tx,
        existing.localBody,
        input.wardIds,
        existing.id
      );

      await tx.ward.updateMany({
        where: { territoryId: existing.id },
        data: { territoryId: null },
      });

      if (resolvedWardIds.length > 0) {
        await tx.ward.updateMany({
          where: { id: { in: resolvedWardIds } },
          data: { territoryId: existing.id },
        });
      }
    }

    return tx.territory.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.wardRange !== undefined ? { wardRange: input.wardRange } : {}),
      },
      include: {
        district: { select: { id: true, code: true, name: true } },
        localBody: { select: { id: true, code: true, name: true, type: true } },
        wards: { orderBy: { wardNumber: 'asc' } },
      },
    });
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'TERRITORY_UPDATED',
    entityType: 'Territory',
    entityId: id,
    oldValues: { name: existing.name, wardRange: existing.wardRange },
    newValues: { name: updated.name, wardRange: updated.wardRange },
    ipAddress,
  });

  return updated;
}

async function setTerritoryStatus(id, isActive, actorUserId, ipAddress) {
  const existing = await prisma.territory.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Territory not found');
  }

  const updated = await prisma.territory.update({
    where: { id },
    data: { isActive },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: isActive ? 'TERRITORY_ACTIVATED' : 'TERRITORY_DEACTIVATED',
    entityType: 'Territory',
    entityId: id,
    oldValues: { isActive: existing.isActive },
    newValues: { isActive: updated.isActive },
    ipAddress,
  });

  return updated;
}

module.exports = {
  listDistricts,
  listLocalBodies,
  createLocalBody,
  listLocalBodyWards,
  listTerritories,
  getTerritoryById,
  createTerritory,
  updateTerritory,
  setTerritoryStatus,
};
