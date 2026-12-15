const bcrypt = require('bcryptjs');
const { Language, RoleName } = require('@prisma/client');
const { prisma } = require('../../config/database');
const { env } = require('../../config/env');
const { recordAuditLog } = require('../../utils/audit');
const {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} = require('../../utils/errors');
const {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} = require('../../utils/jwt');
const { dispatchOtpSms, generateOtp, hashOtp } = require('../../utils/otp');
const { normalizePhone } = require('./auth.schema');

async function issueAuthTokens(user, deviceInfo) {
  const franchise = user.ownedFranchise ?? user.franchiseStaff?.[0]?.franchise ?? null;

  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role.name,
    franchiseId: franchise?.id ?? null,
    territoryId: franchise?.territoryId ?? null,
  });

  const { token: refreshToken } = signRefreshToken(user.id);
  const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      deviceInfo,
      expiresAt: refreshExpiresAt,
    },
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      phone: user.phone,
      email: user.email,
      fullName: user.fullName,
      preferredLanguage: user.preferredLanguage,
      role: user.role.name,
      franchiseId: franchise?.id ?? null,
      territoryId: franchise?.territoryId ?? null,
    },
  };
}

async function requestOtp(rawPhone, purpose) {
  const phone = normalizePhone(rawPhone);
  const otp = generateOtp();
  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  await prisma.otpVerification.updateMany({
    where: { phone, purpose, isUsed: false },
    data: { isUsed: true },
  });

  await prisma.otpVerification.create({
    data: {
      phone,
      otpHash: hashOtp(otp),
      purpose,
      expiresAt,
    },
  });

  await dispatchOtpSms(phone, otp, purpose);

  return {
    phone,
    purpose,
    expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60,
    ...(env.OTP_PROVIDER === 'mock' && env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
  };
}

async function verifyOtpAndAuthenticate(input) {
  const phone = normalizePhone(input.phone);

  const record = await prisma.otpVerification.findFirst({
    where: {
      phone,
      purpose: input.purpose,
      isUsed: false,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    throw new BadRequestError('No active OTP found. Please request a new OTP.');
  }

  if (record.expiresAt < new Date()) {
    throw new BadRequestError('OTP has expired. Please request a new OTP.');
  }

  if (record.attempts >= 5) {
    throw new BadRequestError('Maximum OTP attempts exceeded. Please request a new OTP.');
  }

  if (record.otpHash !== hashOtp(input.otp)) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw new BadRequestError('Invalid OTP');
  }

  await prisma.otpVerification.update({
    where: { id: record.id },
    data: { isUsed: true },
  });

  let user = await prisma.user.findUnique({
    where: { phone },
    include: {
      role: true,
      ownedFranchise: { select: { id: true, territoryId: true } },
      franchiseStaff: {
        where: { isActive: true },
        include: { franchise: { select: { id: true, territoryId: true } } },
        take: 1,
      },
    },
  });

  if (!user) {
    const targetRoleName = input.role ?? RoleName.CUSTOMER;
    const role = await prisma.role.findUnique({ where: { name: targetRoleName } });
    if (!role) {
      throw new NotFoundError(`Role ${targetRoleName} is not configured`);
    }

    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          phone,
          fullName: input.fullName ?? 'Helper User',
          preferredLanguage: input.preferredLanguage ?? Language.EN,
          isPhoneVerified: true,
          roleId: role.id,
        },
        include: {
          role: true,
          ownedFranchise: { select: { id: true, territoryId: true } },
          franchiseStaff: {
            where: { isActive: true },
            include: { franchise: { select: { id: true, territoryId: true } } },
            take: 1,
          },
        },
      });

      if (targetRoleName === RoleName.CUSTOMER) {
        await tx.customer.create({
          data: { userId: created.id },
        });
      }

      return created;
    });

    await recordAuditLog({
      userId: user.id,
      action: 'USER_REGISTERED_OTP',
      entityType: 'User',
      entityId: user.id,
      ipAddress: input.ipAddress,
    });
  } else if (!user.isActive) {
    throw new ForbiddenError('Your account has been deactivated. Contact support.');
  } else if (!user.isPhoneVerified) {
    await prisma.user.update({
      where: { id: user.id },
      data: { isPhoneVerified: true },
    });
  }

  return issueAuthTokens(user, input.deviceInfo);
}

async function loginWithPassword(input) {
  const isEmail = input.identifier.includes('@');
  const where = isEmail
    ? { email: input.identifier.toLowerCase() }
    : { phone: normalizePhone(input.identifier) };

  const user = await prisma.user.findUnique({
    where,
    include: {
      role: true,
      ownedFranchise: { select: { id: true, territoryId: true } },
      franchiseStaff: {
        where: { isActive: true },
        include: { franchise: { select: { id: true, territoryId: true } } },
        take: 1,
      },
    },
  });

  if (!user || !user.passwordHash) {
    throw new UnauthorizedError('Invalid credentials');
  }

  if (!user.isActive) {
    throw new ForbiddenError('Account is deactivated');
  }

  const matches = await bcrypt.compare(input.password, user.passwordHash);
  if (!matches) {
    throw new UnauthorizedError('Invalid credentials');
  }

  await recordAuditLog({
    userId: user.id,
    action: 'USER_LOGIN_PASSWORD',
    entityType: 'User',
    entityId: user.id,
    ipAddress: input.ipAddress,
  });

  return issueAuthTokens(user, input.deviceInfo);
}

async function refreshAccessToken(rawRefreshToken) {
  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawRefreshToken) },
    include: {
      user: {
        include: {
          role: true,
          ownedFranchise: { select: { id: true, territoryId: true } },
          franchiseStaff: {
            where: { isActive: true },
            include: { franchise: { select: { id: true, territoryId: true } } },
            take: 1,
          },
        },
      },
    },
  });

  if (!stored || stored.isRevoked || stored.expiresAt < new Date()) {
    throw new UnauthorizedError('Refresh token is revoked or expired');
  }

  if (!stored.user.isActive || stored.user.id !== payload.sub) {
    throw new UnauthorizedError('User account is invalid');
  }

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { isRevoked: true },
  });

  return issueAuthTokens(stored.user, stored.deviceInfo ?? undefined);
}

async function logoutUser(rawRefreshToken) {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawRefreshToken), isRevoked: false },
    data: { isRevoked: true },
  });
}

async function getCurrentUserProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      phone: true,
      email: true,
      fullName: true,
      preferredLanguage: true,
      avatarUrl: true,
      isPhoneVerified: true,
      lastLoginAt: true,
      role: {
        select: {
          name: true,
          permissions: {
            select: { permission: { select: { code: true } } },
          },
        },
      },
      customer: true,
      worker: {
        select: {
          id: true,
          franchiseId: true,
          territoryId: true,
          verificationStatus: true,
          isAvailableNow: true,
          ratingAvg: true,
          completedJobs: true,
        },
      },
      ownedFranchise: {
        select: {
          id: true,
          franchiseCode: true,
          businessName: true,
          territoryId: true,
          status: true,
        },
      },
    },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return {
    ...user,
    role: user.role.name,
    permissions: user.role.permissions.map((p) => p.permission.code),
  };
}

module.exports = {
  requestOtp,
  verifyOtpAndAuthenticate,
  loginWithPassword,
  refreshAccessToken,
  logoutUser,
  getCurrentUserProfile,
};
