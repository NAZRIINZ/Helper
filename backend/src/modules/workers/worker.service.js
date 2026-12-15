const { Language, RoleName, VerificationStatus } = require('@prisma/client');
const { prisma } = require('../../config/database');
const { recordAuditLog } = require('../../utils/audit');
const { resolveStorageKeyFromUrl, storageService } = require('../../utils/storage');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} = require('../../utils/errors');
const { buildPaginationMeta, parsePagination } = require('../../utils/response');
const { normalizePhone } = require('../auth/auth.schema');

async function getAuthorizedWorkerOrThrow(workerId, actor, options = {}) {
  const worker = await prisma.worker.findUnique({
    where: { id: workerId },
    include: {
      user: {
        select: {
          id: true,
          phone: true,
          email: true,
          fullName: true,
          preferredLanguage: true,
          isActive: true,
          avatarUrl: true,
        },
      },
      franchise: {
        select: { id: true, franchiseCode: true, businessName: true, territoryId: true },
      },
      territory: {
        select: { id: true, code: true, name: true },
      },
      ...(options.includeDetails
        ? {
            workerServices: {
              include: {
                service: {
                  include: { category: { select: { id: true, name: true, nameMl: true } } },
                },
              },
            },
            availability: { orderBy: { dayOfWeek: 'asc' } },
            documents: { orderBy: { createdAt: 'desc' } },
          }
        : {}),
    },
  });

  if (!worker) {
    throw new NotFoundError('Worker not found');
  }

  if (actor.role === RoleName.SUPER_ADMIN) {
    return worker;
  }

  if (
    actor.role === RoleName.FRANCHISE_ADMIN ||
    actor.role === RoleName.FRANCHISE_STAFF
  ) {
    if (!actor.franchiseId || worker.franchiseId !== actor.franchiseId) {
      throw new ForbiddenError('Access denied: worker belongs to another franchise');
    }
    return worker;
  }

  if (actor.role === RoleName.WORKER) {
    if (worker.userId !== actor.id) {
      throw new ForbiddenError('Access denied: cannot access another worker profile');
    }
    return worker;
  }

  throw new ForbiddenError('Access denied');
}

async function listWorkers(query, actor) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) {
    if (!actor.franchiseId) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    where.franchiseId = actor.franchiseId;
  } else if (actor.role === RoleName.WORKER) {
    where.userId = actor.id;
  } else if (actor.role === RoleName.SUPER_ADMIN) {
    if (query.franchiseId) where.franchiseId = String(query.franchiseId);
    if (query.territoryId) where.territoryId = String(query.territoryId);
  }

  if (query.verificationStatus) {
    where.verificationStatus = String(query.verificationStatus);
  }
  if (query.isAvailableNow !== undefined) {
    where.isAvailableNow = query.isAvailableNow === 'true';
  }
  if (query.isActive !== undefined) {
    where.user = { isActive: query.isActive === 'true' };
  }
  if (query.search) {
    where.user = {
      ...(where.user || {}),
      OR: [
        { fullName: { contains: String(query.search), mode: 'insensitive' } },
        { phone: { contains: String(query.search), mode: 'insensitive' } },
      ],
    };
  }

  const [items, total] = await Promise.all([
    prisma.worker.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            phone: true,
            email: true,
            fullName: true,
            preferredLanguage: true,
            isActive: true,
          },
        },
        franchise: { select: { id: true, franchiseCode: true, businessName: true } },
        territory: { select: { id: true, code: true, name: true } },
        _count: { select: { documents: true, workerServices: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.worker.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getWorkerById(id, actor) {
  return getAuthorizedWorkerOrThrow(id, actor, { includeDetails: true });
}

async function registerWorker(input, actor, ipAddress) {
  let targetFranchiseId = input.franchiseId;

  if (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) {
    if (!actor.franchiseId) {
      throw new ForbiddenError('Franchise account is not linked to a franchise');
    }
    if (targetFranchiseId && targetFranchiseId !== actor.franchiseId) {
      throw new ForbiddenError('Cannot register a worker under another franchise');
    }
    targetFranchiseId = actor.franchiseId;
  }

  if (!targetFranchiseId) {
    throw new BadRequestError('franchiseId is required');
  }

  const franchise = await prisma.franchise.findUnique({
    where: { id: targetFranchiseId },
    include: { territory: true },
  });
  if (!franchise || !franchise.isActive) {
    throw new NotFoundError('Active franchise not found');
  }

  const targetTerritoryId = input.territoryId ?? franchise.territoryId;
  if (targetTerritoryId !== franchise.territoryId) {
    throw new BadRequestError('territoryId must match the franchise territory');
  }

  const workerRole = await prisma.role.findUnique({ where: { name: RoleName.WORKER } });
  if (!workerRole) {
    throw new NotFoundError('WORKER role is not configured');
  }

  const created = await prisma.$transaction(async (tx) => {
    let userId = input.userId;

    if (userId) {
      const existingUser = await tx.user.findUnique({
        where: { id: userId },
        include: { worker: true, role: true },
      });
      if (!existingUser) {
        throw new NotFoundError('User not found');
      }
      if (existingUser.worker) {
        throw new ConflictError('User already has a worker profile');
      }
      if (actor.role === RoleName.WORKER && existingUser.id !== actor.id) {
        throw new ForbiddenError('Cannot register worker profile for another user');
      }
      if (existingUser.role.name === RoleName.CUSTOMER) {
        await tx.user.update({
          where: { id: userId },
          data: { roleId: workerRole.id },
        });
      }
    } else if (input.user) {
      if (actor.role === RoleName.WORKER) {
        throw new ForbiddenError('Worker can only register their own profile');
      }
      const normalizedPhone = normalizePhone(input.user.phone);
      const email = input.user.email ? input.user.email.toLowerCase() : undefined;

      const existingUser = await tx.user.findFirst({
        where: {
          OR: [{ phone: normalizedPhone }, ...(email ? [{ email }] : [])],
        },
        include: { worker: true, role: true },
      });

      if (existingUser) {
        if (existingUser.worker) {
          throw new ConflictError('A worker profile already exists for this phone or email');
        }
        userId = existingUser.id;
        if (existingUser.role.name === RoleName.CUSTOMER) {
          await tx.user.update({
            where: { id: userId },
            data: { roleId: workerRole.id },
          });
        }
      } else {
        const newUser = await tx.user.create({
          data: {
            phone: normalizedPhone,
            email,
            fullName: input.user.fullName,
            preferredLanguage: input.user.preferredLanguage ?? Language.EN,
            isPhoneVerified: false,
            roleId: workerRole.id,
          },
        });
        userId = newUser.id;
      }
    }

    return tx.worker.create({
      data: {
        userId,
        franchiseId: franchise.id,
        territoryId: franchise.territoryId,
        bio: input.bio,
        experienceYears: input.experienceYears,
        baseAddress: input.baseAddress,
        serviceRadiusKm: input.serviceRadiusKm,
        whatsappNumber: input.whatsappNumber ? normalizePhone(input.whatsappNumber) : undefined,
      },
      include: {
        user: {
          select: { id: true, phone: true, email: true, fullName: true, isActive: true },
        },
        franchise: { select: { id: true, franchiseCode: true, businessName: true } },
        territory: { select: { id: true, code: true, name: true } },
      },
    });
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_REGISTERED',
    entityType: 'Worker',
    entityId: created.id,
    newValues: { franchiseId: created.franchiseId, territoryId: created.territoryId },
    ipAddress,
  });

  return created;
}

async function updateWorker(id, input, actor, ipAddress) {
  await getAuthorizedWorkerOrThrow(id, actor);

  const updated = await prisma.worker.update({
    where: { id },
    data: {
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
      ...(input.baseAddress !== undefined ? { baseAddress: input.baseAddress } : {}),
      ...(input.serviceRadiusKm !== undefined ? { serviceRadiusKm: input.serviceRadiusKm } : {}),
      ...(input.whatsappNumber !== undefined
        ? { whatsappNumber: normalizePhone(input.whatsappNumber) }
        : {}),
      ...(input.isAvailableNow !== undefined ? { isAvailableNow: input.isAvailableNow } : {}),
      ...(input.bankAccountName !== undefined ? { bankAccountName: input.bankAccountName } : {}),
      ...(input.bankAccountNumber !== undefined
        ? { bankAccountNumber: input.bankAccountNumber }
        : {}),
      ...(input.bankIfsc !== undefined ? { bankIfsc: input.bankIfsc } : {}),
      ...(input.upiId !== undefined ? { upiId: input.upiId } : {}),
    },
    include: {
      user: { select: { id: true, phone: true, fullName: true, isActive: true } },
      franchise: { select: { id: true, franchiseCode: true, businessName: true } },
      territory: { select: { id: true, code: true, name: true } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_UPDATED',
    entityType: 'Worker',
    entityId: id,
    ipAddress,
  });

  return updated;
}

async function assignWorkerFranchise(id, input, actor, ipAddress) {
  const existing = await getAuthorizedWorkerOrThrow(id, actor);
  const franchise = await prisma.franchise.findUnique({
    where: { id: input.franchiseId },
  });
  if (!franchise || !franchise.isActive) {
    throw new NotFoundError('Target active franchise not found');
  }

  const targetTerritoryId = input.territoryId ?? franchise.territoryId;
  if (targetTerritoryId !== franchise.territoryId) {
    throw new BadRequestError('territoryId must match the target franchise territory');
  }

  const updated = await prisma.worker.update({
    where: { id },
    data: {
      franchiseId: franchise.id,
      territoryId: franchise.territoryId,
    },
    include: {
      franchise: { select: { id: true, franchiseCode: true, businessName: true } },
      territory: { select: { id: true, code: true, name: true } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_FRANCHISE_REASSIGNED',
    entityType: 'Worker',
    entityId: id,
    oldValues: { franchiseId: existing.franchiseId, territoryId: existing.territoryId },
    newValues: { franchiseId: updated.franchiseId, territoryId: updated.territoryId },
    ipAddress,
  });

  return updated;
}

async function updateWorkerStatus(id, input, actor, ipAddress) {
  const existing = await getAuthorizedWorkerOrThrow(id, actor);

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isActive !== undefined) {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: input.isActive },
      });
    }

    return tx.worker.update({
      where: { id },
      data: {
        ...(input.verificationStatus !== undefined
          ? {
              verificationStatus: input.verificationStatus,
              verifiedAt:
                input.verificationStatus === VerificationStatus.APPROVED ? new Date() : null,
              verifiedByUserId:
                input.verificationStatus === VerificationStatus.APPROVED ? actor.id : null,
            }
          : {}),
        ...(input.isActive === false ? { isAvailableNow: false } : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, isActive: true } },
      },
    });
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_STATUS_UPDATED',
    entityType: 'Worker',
    entityId: id,
    oldValues: {
      verificationStatus: existing.verificationStatus,
      isActive: existing.user.isActive,
    },
    newValues: {
      verificationStatus: updated.verificationStatus,
      isActive: updated.user.isActive,
    },
    ipAddress,
  });

  return updated;
}

// Worker Documents
async function listWorkerDocuments(workerId, actor) {
  await getAuthorizedWorkerOrThrow(workerId, actor);
  return prisma.workerDocument.findMany({
    where: { workerId },
    orderBy: { createdAt: 'desc' },
  });
}

async function getWorkerDocumentById(workerId, docId, actor) {
  await getAuthorizedWorkerOrThrow(workerId, actor);
  const doc = await prisma.workerDocument.findUnique({ where: { id: docId } });
  if (!doc || doc.workerId !== workerId) {
    throw new NotFoundError('Worker document not found');
  }
  return doc;
}

async function addWorkerDocument(workerId, input, actor, ipAddress) {
  await getAuthorizedWorkerOrThrow(workerId, actor);
  if (!input.fileUrl) {
    throw new BadRequestError('A document file or fileUrl is required');
  }

  const doc = await prisma.workerDocument.create({
    data: {
      workerId,
      documentType: input.documentType,
      documentNumber: input.documentNumber,
      fileUrl: input.fileUrl,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_DOCUMENT_UPLOADED',
    entityType: 'WorkerDocument',
    entityId: doc.id,
    newValues: { workerId, documentType: doc.documentType },
    ipAddress,
  });

  return doc;
}

async function reviewWorkerDocument(workerId, docId, input, actor, ipAddress) {
  await getAuthorizedWorkerOrThrow(workerId, actor);
  const existing = await prisma.workerDocument.findUnique({ where: { id: docId } });
  if (!existing || existing.workerId !== workerId) {
    throw new NotFoundError('Worker document not found');
  }

  const updated = await prisma.workerDocument.update({
    where: { id: docId },
    data: {
      status: input.status,
      verificationNote: input.verificationNote,
      reviewedByUserId: actor.id,
      reviewedAt: new Date(),
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_DOCUMENT_REVIEWED',
    entityType: 'WorkerDocument',
    entityId: docId,
    oldValues: { status: existing.status },
    newValues: { status: updated.status },
    ipAddress,
  });

  return updated;
}

async function getWorkerDocumentFile(workerId, docId, actor) {
  const doc = await getWorkerDocumentById(workerId, docId, actor);
  const key = resolveStorageKeyFromUrl(doc.fileUrl);
  if (!key) {
    throw new NotFoundError('Document file is not stored in managed storage');
  }
  const { stream, contentType } = await storageService.getFileStream(key);
  return { stream, contentType, doc };
}

async function deleteWorkerDocument(workerId, docId, actor, ipAddress) {
  const existing = await getWorkerDocumentById(workerId, docId, actor);

  await prisma.$transaction(async (tx) => {
    await tx.workerDocument.delete({ where: { id: docId } });

    const key = resolveStorageKeyFromUrl(existing.fileUrl);
    if (key) {
      await storageService.deleteFile(key);
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: 'WORKER_DOCUMENT_DELETED',
        entityType: 'WorkerDocument',
        entityId: docId,
        oldValues: { workerId, documentType: existing.documentType },
        ipAddress,
      },
    });
  });
}

// Services & Worker Services
async function listAvailableServices(query) {
  const where = { isActive: true };
  if (query.categoryId) {
    where.categoryId = String(query.categoryId);
  }
  return prisma.service.findMany({
    where,
    include: {
      category: { select: { id: true, slug: true, name: true, nameMl: true } },
    },
    orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
  });
}

async function assignWorkerService(workerId, input, actor, ipAddress) {
  await getAuthorizedWorkerOrThrow(workerId, actor);

  const service = await prisma.service.findUnique({ where: { id: input.serviceId } });
  if (!service || !service.isActive) {
    throw new NotFoundError('Active service not found');
  }

  const existing = await prisma.workerService.findUnique({
    where: { workerId_serviceId: { workerId, serviceId: input.serviceId } },
  });
  if (existing) {
    throw new ConflictError('Service is already assigned to this worker');
  }

  const created = await prisma.workerService.create({
    data: {
      workerId,
      serviceId: input.serviceId,
      customPrice: input.customPrice,
    },
    include: {
      service: { include: { category: { select: { id: true, name: true, nameMl: true } } } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_SERVICE_ASSIGNED',
    entityType: 'WorkerService',
    entityId: created.id,
    newValues: { workerId, serviceId: input.serviceId },
    ipAddress,
  });

  return created;
}

async function updateWorkerService(workerId, workerServiceId, input, actor) {
  await getAuthorizedWorkerOrThrow(workerId, actor);
  const existing = await prisma.workerService.findUnique({ where: { id: workerServiceId } });
  if (!existing || existing.workerId !== workerId) {
    throw new NotFoundError('Worker service assignment not found');
  }

  return prisma.workerService.update({
    where: { id: workerServiceId },
    data: {
      ...(input.customPrice !== undefined ? { customPrice: input.customPrice } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: {
      service: true,
    },
  });
}

async function removeWorkerService(workerId, workerServiceId, actor) {
  await getAuthorizedWorkerOrThrow(workerId, actor);
  const existing = await prisma.workerService.findUnique({ where: { id: workerServiceId } });
  if (!existing || existing.workerId !== workerId) {
    throw new NotFoundError('Worker service assignment not found');
  }

  await prisma.workerService.delete({ where: { id: workerServiceId } });
}

// Worker Availability
async function getWorkerAvailability(workerId, actor) {
  await getAuthorizedWorkerOrThrow(workerId, actor);
  return prisma.workerAvailability.findMany({
    where: { workerId },
    orderBy: { dayOfWeek: 'asc' },
  });
}

async function upsertWorkerAvailability(workerId, schedules, actor) {
  await getAuthorizedWorkerOrThrow(workerId, actor);

  const days = schedules.map((s) => s.dayOfWeek);
  if (new Set(days).size !== days.length) {
    throw new BadRequestError('Duplicate dayOfWeek entries in availability schedule');
  }

  return prisma.$transaction(async (tx) => {
    const results = [];
    for (const slot of schedules) {
      const saved = await tx.workerAvailability.upsert({
        where: { workerId_dayOfWeek: { workerId, dayOfWeek: slot.dayOfWeek } },
        update: {
          startTime: slot.startTime,
          endTime: slot.endTime,
          isEnabled: slot.isEnabled,
        },
        create: {
          workerId,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          isEnabled: slot.isEnabled,
        },
      });
      results.push(saved);
    }
    return results;
  });
}

module.exports = {
  listWorkers,
  getWorkerById,
  registerWorker,
  updateWorker,
  assignWorkerFranchise,
  updateWorkerStatus,
  listWorkerDocuments,
  getWorkerDocumentById,
  addWorkerDocument,
  reviewWorkerDocument,
  getWorkerDocumentFile,
  deleteWorkerDocument,
  listAvailableServices,
  assignWorkerService,
  updateWorkerService,
  removeWorkerService,
  getWorkerAvailability,
  upsertWorkerAvailability,
};
