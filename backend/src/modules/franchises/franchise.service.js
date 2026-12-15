const bcrypt = require('bcryptjs');
const { Language, RoleName, VerificationStatus } = require('@prisma/client');
const { prisma } = require('../../config/database');
const { recordAuditLog } = require('../../utils/audit');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} = require('../../utils/errors');
const { buildPaginationMeta, parsePagination } = require('../../utils/response');
const { normalizePhone } = require('../auth/auth.schema');

async function listFranchises(query, actor) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (actor.role !== RoleName.SUPER_ADMIN) {
    if (!actor.franchiseId) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    where.id = actor.franchiseId;
  } else {
    if (query.status) {
      where.status = String(query.status);
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive === 'true';
    }
    if (query.districtId) {
      where.territory = { districtId: String(query.districtId) };
    }
    if (query.search) {
      where.OR = [
        { businessName: { contains: String(query.search), mode: 'insensitive' } },
        { franchiseCode: { contains: String(query.search), mode: 'insensitive' } },
      ];
    }
  }

  const [items, total] = await Promise.all([
    prisma.franchise.findMany({
      where,
      include: {
        owner: { select: { id: true, fullName: true, phone: true, email: true } },
        territory: {
          select: {
            id: true,
            code: true,
            name: true,
            localBodyType: true,
            district: { select: { id: true, code: true, name: true } },
          },
        },
        _count: { select: { staff: true, workers: true, bookings: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.franchise.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getFranchiseById(id) {
  const franchise = await prisma.franchise.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, fullName: true, phone: true, email: true, isActive: true } },
      territory: {
        include: {
          district: { select: { id: true, code: true, name: true, nameMl: true } },
          localBody: { select: { id: true, code: true, name: true, type: true } },
          wards: { orderBy: { wardNumber: 'asc' } },
        },
      },
      _count: { select: { staff: true, workers: true, bookings: true } },
    },
  });

  if (!franchise) {
    throw new NotFoundError('Franchise not found');
  }

  return franchise;
}

async function createFranchise(input, actorUserId, ipAddress) {
  const existingCode = await prisma.franchise.findUnique({
    where: { franchiseCode: input.franchiseCode },
  });
  if (existingCode) {
    throw new ConflictError(`Franchise code ${input.franchiseCode} already exists`);
  }

  const territory = await prisma.territory.findUnique({
    where: { id: input.territoryId },
    include: { franchise: true },
  });
  if (!territory) {
    throw new NotFoundError('Assigned territory not found');
  }
  if (!territory.isActive) {
    throw new BadRequestError('Cannot assign a franchise to an inactive territory');
  }
  if (territory.franchise) {
    throw new ConflictError('This territory is already assigned to another franchise');
  }

  const franchiseAdminRole = await prisma.role.findUnique({
    where: { name: RoleName.FRANCHISE_ADMIN },
  });
  if (!franchiseAdminRole) {
    throw new NotFoundError('FRANCHISE_ADMIN role is not configured');
  }

  const created = await prisma.$transaction(async (tx) => {
    let ownerUserId = input.ownerUserId;

    if (ownerUserId) {
      const existingOwner = await tx.user.findUnique({
        where: { id: ownerUserId },
        include: { ownedFranchise: true, role: true },
      });
      if (!existingOwner) {
        throw new NotFoundError('Owner user not found');
      }
      if (existingOwner.ownedFranchise) {
        throw new ConflictError('This user already owns another franchise');
      }
      if (
        existingOwner.role.name !== RoleName.SUPER_ADMIN &&
        existingOwner.role.name !== RoleName.FRANCHISE_ADMIN
      ) {
        await tx.user.update({
          where: { id: ownerUserId },
          data: { roleId: franchiseAdminRole.id },
        });
      }
    } else if (input.owner) {
      const normalizedOwnerPhone = normalizePhone(input.owner.phone);
      const ownerEmail = input.owner.email ? input.owner.email.toLowerCase() : undefined;

      const existingOwner = await tx.user.findFirst({
        where: {
          OR: [
            { phone: normalizedOwnerPhone },
            ...(ownerEmail ? [{ email: ownerEmail }] : []),
          ],
        },
        include: { ownedFranchise: true, role: true },
      });

      if (existingOwner) {
        if (existingOwner.ownedFranchise) {
          throw new ConflictError('A user with this phone or email already owns a franchise');
        }
        ownerUserId = existingOwner.id;
        if (
          existingOwner.role.name !== RoleName.SUPER_ADMIN &&
          existingOwner.role.name !== RoleName.FRANCHISE_ADMIN
        ) {
          await tx.user.update({
            where: { id: existingOwner.id },
            data: { roleId: franchiseAdminRole.id },
          });
        }
      } else {
        const passwordHash = input.owner.password
          ? await bcrypt.hash(input.owner.password, 10)
          : undefined;
        const newOwner = await tx.user.create({
          data: {
            phone: normalizedOwnerPhone,
            email: ownerEmail,
            passwordHash,
            fullName: input.owner.fullName,
            preferredLanguage: input.owner.preferredLanguage ?? Language.EN,
            isPhoneVerified: true,
            roleId: franchiseAdminRole.id,
          },
        });
        ownerUserId = newOwner.id;
      }
    }

    return tx.franchise.create({
      data: {
        franchiseCode: input.franchiseCode,
        businessName: input.businessName,
        ownerUserId,
        territoryId: input.territoryId,
        contactPhone: normalizePhone(input.contactPhone),
        contactEmail: input.contactEmail?.toLowerCase(),
        officeAddress: input.officeAddress,
        gstNumber: input.gstNumber,
        agreementNumber: input.agreementNumber,
        agreementFeePaid: input.agreementFeePaid ?? 0,
        agreementStart: input.agreementStart ? new Date(input.agreementStart) : undefined,
        agreementEnd: input.agreementEnd ? new Date(input.agreementEnd) : undefined,
        status: input.status ?? VerificationStatus.PENDING,
      },
      include: {
        owner: { select: { id: true, fullName: true, phone: true, email: true } },
        territory: { select: { id: true, code: true, name: true, localBodyType: true } },
      },
    });
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'FRANCHISE_CREATED',
    entityType: 'Franchise',
    entityId: created.id,
    newValues: {
      franchiseCode: created.franchiseCode,
      territoryId: created.territoryId,
      ownerUserId: created.ownerUserId,
    },
    ipAddress,
  });

  return created;
}

async function updateFranchise(id, input, actor, ipAddress) {
  const existing = await prisma.franchise.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Franchise not found');
  }

  const isSuperAdmin = actor.role === RoleName.SUPER_ADMIN;
  if (!isSuperAdmin && (input.territoryId !== undefined || input.agreementFeePaid !== undefined)) {
    throw new ForbiddenError('Only Super Admin can change territory or agreement fee');
  }

  if (input.territoryId && input.territoryId !== existing.territoryId) {
    const newTerritory = await prisma.territory.findUnique({
      where: { id: input.territoryId },
      include: { franchise: true },
    });
    if (!newTerritory) {
      throw new NotFoundError('Target territory not found');
    }
    if (!newTerritory.isActive) {
      throw new BadRequestError('Target territory is inactive');
    }
    if (newTerritory.franchise) {
      throw new ConflictError('Target territory is already assigned to another franchise');
    }
  }

  const updated = await prisma.franchise.update({
    where: { id },
    data: {
      ...(input.businessName !== undefined ? { businessName: input.businessName } : {}),
      ...(input.territoryId !== undefined ? { territoryId: input.territoryId } : {}),
      ...(input.contactPhone !== undefined
        ? { contactPhone: normalizePhone(input.contactPhone) }
        : {}),
      ...(input.contactEmail !== undefined
        ? { contactEmail: input.contactEmail.toLowerCase() }
        : {}),
      ...(input.officeAddress !== undefined ? { officeAddress: input.officeAddress } : {}),
      ...(input.gstNumber !== undefined ? { gstNumber: input.gstNumber } : {}),
      ...(input.agreementNumber !== undefined ? { agreementNumber: input.agreementNumber } : {}),
      ...(input.agreementFeePaid !== undefined ? { agreementFeePaid: input.agreementFeePaid } : {}),
      ...(input.agreementStart !== undefined
        ? { agreementStart: new Date(input.agreementStart) }
        : {}),
      ...(input.agreementEnd !== undefined ? { agreementEnd: new Date(input.agreementEnd) } : {}),
    },
    include: {
      owner: { select: { id: true, fullName: true, phone: true, email: true } },
      territory: { select: { id: true, code: true, name: true } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'FRANCHISE_UPDATED',
    entityType: 'Franchise',
    entityId: id,
    oldValues: {
      businessName: existing.businessName,
      territoryId: existing.territoryId,
    },
    newValues: {
      businessName: updated.businessName,
      territoryId: updated.territoryId,
    },
    ipAddress,
  });

  return updated;
}

async function updateFranchiseStatus(id, input, actorUserId, ipAddress) {
  const existing = await prisma.franchise.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Franchise not found');
  }

  const updated = await prisma.franchise.update({
    where: { id },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'FRANCHISE_STATUS_UPDATED',
    entityType: 'Franchise',
    entityId: id,
    oldValues: { status: existing.status, isActive: existing.isActive },
    newValues: { status: updated.status, isActive: updated.isActive },
    ipAddress,
  });

  return updated;
}

async function listFranchiseStaff(franchiseId) {
  const franchise = await prisma.franchise.findUnique({ where: { id: franchiseId } });
  if (!franchise) {
    throw new NotFoundError('Franchise not found');
  }

  return prisma.franchiseStaff.findMany({
    where: { franchiseId },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          isActive: true,
          role: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

async function addFranchiseStaff(franchiseId, input, actorUserId, ipAddress) {
  const franchise = await prisma.franchise.findUnique({ where: { id: franchiseId } });
  if (!franchise) {
    throw new NotFoundError('Franchise not found');
  }

  const staffRole = await prisma.role.findUnique({
    where: { name: RoleName.FRANCHISE_STAFF },
  });
  if (!staffRole) {
    throw new NotFoundError('FRANCHISE_STAFF role is not configured');
  }

  const created = await prisma.$transaction(async (tx) => {
    let userId = input.userId;

    if (userId) {
      const existingUser = await tx.user.findUnique({
        where: { id: userId },
        include: { role: true },
      });
      if (!existingUser) {
        throw new NotFoundError('User not found');
      }
      if (existingUser.role.name === RoleName.CUSTOMER || existingUser.role.name === RoleName.WORKER) {
        await tx.user.update({
          where: { id: userId },
          data: { roleId: staffRole.id },
        });
      }
    } else if (input.user) {
      const normalizedPhone = normalizePhone(input.user.phone);
      const email = input.user.email ? input.user.email.toLowerCase() : undefined;

      const existingUser = await tx.user.findFirst({
        where: {
          OR: [{ phone: normalizedPhone }, ...(email ? [{ email }] : [])],
        },
        include: { role: true },
      });

      if (existingUser) {
        userId = existingUser.id;
        if (existingUser.role.name === RoleName.CUSTOMER || existingUser.role.name === RoleName.WORKER) {
          await tx.user.update({
            where: { id: userId },
            data: { roleId: staffRole.id },
          });
        }
      } else {
        const passwordHash = input.user.password
          ? await bcrypt.hash(input.user.password, 10)
          : undefined;
        const newUser = await tx.user.create({
          data: {
            phone: normalizedPhone,
            email,
            passwordHash,
            fullName: input.user.fullName,
            preferredLanguage: input.user.preferredLanguage ?? Language.EN,
            isPhoneVerified: true,
            roleId: staffRole.id,
          },
        });
        userId = newUser.id;
      }
    }

    const duplicate = await tx.franchiseStaff.findUnique({
      where: { franchiseId_userId: { franchiseId, userId } },
    });
    if (duplicate) {
      throw new ConflictError('User is already assigned as staff to this franchise');
    }

    return tx.franchiseStaff.create({
      data: {
        franchiseId,
        userId,
        designation: input.designation,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            email: true,
            role: { select: { name: true } },
          },
        },
      },
    });
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'FRANCHISE_STAFF_ADDED',
    entityType: 'FranchiseStaff',
    entityId: created.id,
    newValues: { franchiseId, userId: created.userId, designation: created.designation },
    ipAddress,
  });

  return created;
}

async function updateFranchiseStaff(franchiseId, staffId, input, actorUserId, ipAddress) {
  const existing = await prisma.franchiseStaff.findUnique({
    where: { id: staffId },
  });
  if (!existing || existing.franchiseId !== franchiseId) {
    throw new NotFoundError('Franchise staff member not found');
  }

  const updated = await prisma.franchiseStaff.update({
    where: { id: staffId },
    data: {
      ...(input.designation !== undefined ? { designation: input.designation } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          role: { select: { name: true } },
        },
      },
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'FRANCHISE_STAFF_UPDATED',
    entityType: 'FranchiseStaff',
    entityId: staffId,
    oldValues: { designation: existing.designation, isActive: existing.isActive },
    newValues: { designation: updated.designation, isActive: updated.isActive },
    ipAddress,
  });

  return updated;
}

module.exports = {
  listFranchises,
  getFranchiseById,
  createFranchise,
  updateFranchise,
  updateFranchiseStatus,
  listFranchiseStaff,
  addFranchiseStaff,
  updateFranchiseStaff,
};
