const { RoleName } = require('@prisma/client');
const { prisma } = require('../config/database');
const { ForbiddenError, UnauthorizedError } = require('../utils/errors');
const { verifyAccessToken } = require('../utils/jwt');

async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    const payload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
        ownedFranchise: { select: { id: true, territoryId: true, isActive: true } },
        franchiseStaff: {
          where: { isActive: true },
          include: { franchise: { select: { id: true, territoryId: true } } },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account is inactive or does not exist');
    }

    const franchise = user.ownedFranchise ?? user.franchiseStaff[0]?.franchise ?? null;

    req.user = {
      id: user.id,
      role: user.role.name,
      franchiseId: franchise?.id ?? payload.franchiseId ?? null,
      territoryId: franchise?.territoryId ?? payload.territoryId ?? null,
      permissions: user.role.permissions.map((rp) => rp.permission.code),
    };

    next();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      next(error);
      return;
    }
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}

function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError(`Access denied for role ${req.user.role}`));
      return;
    }
    next();
  };
}

function requirePermissions(...requiredPermissions) {
  return (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (req.user.role === RoleName.SUPER_ADMIN) {
      next();
      return;
    }
    const hasAll = requiredPermissions.every((perm) => req.user.permissions.includes(perm));
    if (!hasAll) {
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }
    next();
  };
}

function requireTerritoryScope(getTargetTerritoryId) {
  return async (req, _res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      if (req.user.role === RoleName.SUPER_ADMIN) {
        next();
        return;
      }
      if (
        req.user.role === RoleName.FRANCHISE_ADMIN ||
        req.user.role === RoleName.FRANCHISE_STAFF
      ) {
        const targetTerritoryId = await getTargetTerritoryId(req);
        if (!req.user.territoryId || !targetTerritoryId || req.user.territoryId !== targetTerritoryId) {
          throw new ForbiddenError('Territory access violation: cannot access another franchise territory');
        }
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = {
  authenticate,
  requireRoles,
  requirePermissions,
  requireTerritoryScope,
};
