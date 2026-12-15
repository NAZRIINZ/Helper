const crypto = require('crypto');
const {
  BookingStatus,
  PaymentMethod,
  PaymentStatus,
  PayoutStatus,
  Prisma,
  RoleName,
  SettlementStatus,
} = require('@prisma/client');
const { prisma } = require('../../config/database');
const { env } = require('../../config/env');
const { recordAuditLog } = require('../../utils/audit');
const {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} = require('../../utils/errors');
const { buildPaginationMeta, parsePagination } = require('../../utils/response');

const Decimal = Prisma.Decimal;

const ALLOWED_PAYMENT_TRANSITIONS = {
  [PaymentStatus.PENDING]: [
    PaymentStatus.AUTHORIZED,
    PaymentStatus.CAPTURED,
    PaymentStatus.FAILED,
  ],
  [PaymentStatus.AUTHORIZED]: [PaymentStatus.CAPTURED, PaymentStatus.FAILED],
  [PaymentStatus.CAPTURED]: [PaymentStatus.REFUND_REQUESTED, PaymentStatus.REFUNDED],
  [PaymentStatus.FAILED]: [PaymentStatus.PENDING, PaymentStatus.CAPTURED],
  [PaymentStatus.REFUND_REQUESTED]: [PaymentStatus.REFUNDED],
  [PaymentStatus.REFUNDED]: [],
};

const ALLOWED_SETTLEMENT_TRANSITIONS = {
  [SettlementStatus.PENDING]: [SettlementStatus.APPROVED, SettlementStatus.DISPUTED],
  [SettlementStatus.APPROVED]: [SettlementStatus.SETTLED, SettlementStatus.DISPUTED],
  [SettlementStatus.DISPUTED]: [SettlementStatus.APPROVED, SettlementStatus.SETTLED],
  [SettlementStatus.SETTLED]: [],
};

const ALLOWED_PAYOUT_TRANSITIONS = {
  [PayoutStatus.PENDING]: [PayoutStatus.PROCESSING, PayoutStatus.PAID, PayoutStatus.FAILED],
  [PayoutStatus.PROCESSING]: [PayoutStatus.PAID, PayoutStatus.FAILED],
  [PayoutStatus.FAILED]: [PayoutStatus.PENDING, PayoutStatus.PROCESSING],
  [PayoutStatus.PAID]: [],
};

function assertPercentSumEquals100(workerPct, franchisePct, platformPct) {
  const sum = new Decimal(workerPct)
    .plus(new Decimal(franchisePct))
    .plus(new Decimal(platformPct));
  if (!sum.equals(new Decimal(100))) {
    throw new BadRequestError(
      `Commission percentages must sum to 100.00 (got ${sum.toFixed(2)})`
    );
  }
}

// -----------------------------------------------------------------------------
// 1. PAYMENTS
// -----------------------------------------------------------------------------

async function listPayments(query, actor) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (actor.role === RoleName.CUSTOMER) {
    const customer = await prisma.customer.findUnique({ where: { userId: actor.id } });
    if (!customer) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.booking = { customerId: customer.id };
  } else if (actor.role === RoleName.WORKER) {
    const worker = await prisma.worker.findUnique({ where: { userId: actor.id } });
    if (!worker) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.booking = { assignedWorkerId: worker.id };
  } else if (
    actor.role === RoleName.FRANCHISE_ADMIN ||
    actor.role === RoleName.FRANCHISE_STAFF
  ) {
    if (!actor.franchiseId) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.booking = { franchiseId: actor.franchiseId };
  }

  if (query.status) {
    where.status = String(query.status);
  }
  if (query.method) {
    where.method = String(query.method);
  }

  const [items, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        booking: {
          select: {
            id: true,
            bookingNumber: true,
            status: true,
            franchiseId: true,
            quotedAmount: true,
            finalAmount: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.payment.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getPaymentById(id, actor) {
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: {
      booking: {
        include: {
          customer: { select: { userId: true } },
          assignedWorker: { select: { userId: true } },
        },
      },
    },
  });

  if (!payment) {
    throw new NotFoundError('Payment not found');
  }

  if (actor.role === RoleName.SUPER_ADMIN) return payment;
  if (actor.role === RoleName.CUSTOMER && payment.booking.customer.userId === actor.id) {
    return payment;
  }
  if (
    actor.role === RoleName.WORKER &&
    payment.booking.assignedWorker?.userId === actor.id
  ) {
    return payment;
  }
  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    actor.franchiseId &&
    payment.booking.franchiseId === actor.franchiseId
  ) {
    return payment;
  }

  throw new ForbiddenError('Access denied to this payment record');
}

async function createPayment(input, actor, ipAddress) {
  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    include: {
      customer: { select: { userId: true } },
      payment: true,
    },
  });

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  if (actor.role === RoleName.CUSTOMER && booking.customer.userId !== actor.id) {
    throw new ForbiddenError('Cannot create payment for another customer booking');
  }
  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    booking.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Cannot create payment for another franchise booking');
  }

  if (booking.payment) {
    throw new ConflictError('A payment record already exists for this booking');
  }

  if (
    booking.status !== BookingStatus.COMPLETED &&
    booking.status !== BookingStatus.PAYMENT_PENDING
  ) {
    throw new BadRequestError(
      `Booking must be COMPLETED or PAYMENT_PENDING before payment (current: ${booking.status})`
    );
  }

  const expectedAmount = new Decimal(booking.finalAmount ?? booking.quotedAmount);
  const providedAmount = new Decimal(input.grossAmount);
  if (!expectedAmount.equals(providedAmount)) {
    throw new BadRequestError(
      `Payment amount (${providedAmount.toFixed(2)}) must match booking amount (${expectedAmount.toFixed(2)})`
    );
  }

  // Only manual CASH/UPI recorded by Franchise/Admin or verified gateway signature can be CAPTURED immediately
  let initialStatus = PaymentStatus.PENDING;
  if (input.markCaptured) {
    if (input.method === PaymentMethod.ONLINE_RAZORPAY && !input.gatewaySignature) {
      throw new BadRequestError(
        'Online gateway payment cannot be marked CAPTURED without verified gatewaySignature'
      );
    }
    if (
      (input.method === PaymentMethod.CASH || input.method === PaymentMethod.UPI) &&
      actor.role === RoleName.CUSTOMER
    ) {
      throw new ForbiddenError('Only Franchise or Admin can confirm CASH/UPI collection');
    }
    initialStatus = PaymentStatus.CAPTURED;
  }

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        bookingId: booking.id,
        method: input.method,
        status: initialStatus,
        grossAmount: providedAmount,
        taxAmount: new Decimal(input.taxAmount),
        gatewayFee: new Decimal(input.gatewayFee),
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        gatewaySignature: input.gatewaySignature,
        paidAt: initialStatus === PaymentStatus.CAPTURED ? new Date() : null,
      },
    });

    const nextBookingStatus =
      initialStatus === PaymentStatus.CAPTURED
        ? BookingStatus.PAYMENT_COMPLETED
        : BookingStatus.PAYMENT_PENDING;

    await tx.booking.update({
      where: { id: booking.id },
      data: { status: nextBookingStatus },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId: booking.id,
        fromStatus: booking.status,
        toStatus: nextBookingStatus,
        changedByUserId: actor.id,
        note: `Payment ${initialStatus} via ${input.method}`,
      },
    });

    return created;
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'PAYMENT_CREATED',
    entityType: 'Payment',
    entityId: payment.id,
    newValues: {
      bookingId: booking.id,
      method: payment.method,
      status: payment.status,
      grossAmount: String(payment.grossAmount),
    },
    ipAddress,
  });

  return payment;
}

async function updatePaymentStatus(id, input, actor, ipAddress) {
  const existing = await prisma.payment.findUnique({
    where: { id },
    include: { booking: true },
  });
  if (!existing) {
    throw new NotFoundError('Payment not found');
  }

  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    existing.booking.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Cannot update payment for another franchise');
  }

  const allowed = ALLOWED_PAYMENT_TRANSITIONS[existing.status] || [];
  if (!allowed.includes(input.status)) {
    throw new BadRequestError(
      `Invalid payment status transition from ${existing.status} to ${input.status}`
    );
  }

  if (
    input.status === PaymentStatus.CAPTURED &&
    existing.method === PaymentMethod.ONLINE_RAZORPAY &&
    !input.gatewaySignature &&
    !existing.gatewaySignature
  ) {
    throw new BadRequestError(
      'Online gateway capture requires a verified gatewaySignature'
    );
  }

  if (input.status === PaymentStatus.REFUNDED) {
    const refundAmt = new Decimal(input.refundAmount ?? existing.grossAmount);
    if (refundAmt.greaterThan(existing.grossAmount)) {
      throw new BadRequestError('Refund amount cannot exceed grossAmount');
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.update({
      where: { id },
      data: {
        status: input.status,
        ...(input.gatewayPaymentId ? { gatewayPaymentId: input.gatewayPaymentId } : {}),
        ...(input.gatewaySignature ? { gatewaySignature: input.gatewaySignature } : {}),
        ...(input.status === PaymentStatus.CAPTURED ? { paidAt: new Date() } : {}),
        ...(input.status === PaymentStatus.REFUND_REQUESTED
          ? { refundReason: input.refundReason }
          : {}),
        ...(input.status === PaymentStatus.REFUNDED
          ? {
              refundAmount: new Decimal(input.refundAmount ?? existing.grossAmount),
              refundedAt: new Date(),
              refundReason: input.refundReason ?? existing.refundReason,
            }
          : {}),
      },
    });

    if (
      input.status === PaymentStatus.CAPTURED &&
      existing.booking.status !== BookingStatus.PAYMENT_COMPLETED
    ) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: { status: BookingStatus.PAYMENT_COMPLETED },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: existing.bookingId,
          fromStatus: existing.booking.status,
          toStatus: BookingStatus.PAYMENT_COMPLETED,
          changedByUserId: actor.id,
          note: 'Payment captured',
        },
      });
    } else if (
      input.status === PaymentStatus.REFUND_REQUESTED &&
      existing.booking.status !== BookingStatus.REFUND_REQUESTED
    ) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: { status: BookingStatus.REFUND_REQUESTED },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: existing.bookingId,
          fromStatus: existing.booking.status,
          toStatus: BookingStatus.REFUND_REQUESTED,
          changedByUserId: actor.id,
          note: input.refundReason || 'Refund requested',
        },
      });
    }

    return payment;
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'PAYMENT_STATUS_UPDATED',
    entityType: 'Payment',
    entityId: id,
    oldValues: { status: existing.status },
    newValues: { status: updated.status },
    ipAddress,
  });

  return updated;
}

const DEMO_CHANNEL_TO_METHOD = {
  UPI_DEMO: PaymentMethod.UPI,
  CARD_DEMO: PaymentMethod.ONLINE_RAZORPAY,
  CASH: PaymentMethod.CASH,
};

async function initiateDemoPayment(input, actor, ipAddress) {
  if (process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production') {
    throw new AppError(
      'Demo payments are disabled in production',
      403,
      'DEMO_PAYMENTS_DISABLED'
    );
  }

  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    include: {
      customer: { select: { userId: true } },
      payment: true,
    },
  });

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  if (actor.role === RoleName.CUSTOMER && booking.customer.userId !== actor.id) {
    throw new ForbiddenError('Cannot initiate payment for another customer booking');
  }
  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    booking.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Cannot initiate payment for another franchise booking');
  }

  if (booking.payment && booking.payment.status !== PaymentStatus.FAILED) {
    throw new ConflictError('A payment record already exists for this booking');
  }

  if (
    booking.status !== BookingStatus.COMPLETED &&
    booking.status !== BookingStatus.PAYMENT_PENDING
  ) {
    throw new BadRequestError(
      `Booking must be COMPLETED or PAYMENT_PENDING before payment (current: ${booking.status})`
    );
  }

  // Always compute amount from backend booking record, never from frontend
  const amount = new Decimal(booking.finalAmount ?? booking.quotedAmount);
  const method = DEMO_CHANNEL_TO_METHOD[input.demoChannel];
  const orderRef = `DEMO-ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const payment = await prisma.$transaction(async (tx) => {
    const saved = booking.payment
      ? await tx.payment.update({
          where: { id: booking.payment.id },
          data: {
            method,
            status: PaymentStatus.PENDING,
            grossAmount: amount,
            gatewayOrderId: orderRef,
            gatewayPaymentId: null,
            gatewaySignature: null,
          },
        })
      : await tx.payment.create({
          data: {
            bookingId: booking.id,
            method,
            status: PaymentStatus.PENDING,
            grossAmount: amount,
            gatewayOrderId: orderRef,
          },
        });

    if (booking.status === BookingStatus.COMPLETED) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.PAYMENT_PENDING },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: BookingStatus.PAYMENT_PENDING,
          changedByUserId: actor.id,
          note: `Demo payment initiated (${input.demoChannel}, ref: ${orderRef})`,
        },
      });
    }

    return saved;
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'DEMO_PAYMENT_INITIATED',
    entityType: 'Payment',
    entityId: payment.id,
    newValues: {
      bookingId: booking.id,
      demoChannel: input.demoChannel,
      gatewayOrderId: orderRef,
      grossAmount: String(amount),
    },
    ipAddress,
  });

  return payment;
}

async function confirmDemoPayment(input, actor, ipAddress) {
  if (process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production') {
    throw new AppError(
      'Demo payments are disabled in production',
      403,
      'DEMO_PAYMENTS_DISABLED'
    );
  }

  const existing = await prisma.payment.findUnique({
    where: { id: input.paymentId },
    include: {
      booking: {
        include: {
          customer: { select: { userId: true } },
          commission: true,
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError('Payment not found');
  }

  if (actor.role === RoleName.CUSTOMER && existing.booking.customer.userId !== actor.id) {
    throw new ForbiddenError('Cannot confirm payment for another customer booking');
  }
  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    existing.booking.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Cannot confirm payment for another franchise booking');
  }

  if (!existing.gatewayOrderId || !existing.gatewayOrderId.startsWith('DEMO-ORD-')) {
    throw new BadRequestError('Only initiated DEMO payments can be confirmed via demo endpoint');
  }

  if (existing.status !== PaymentStatus.PENDING) {
    throw new ConflictError(`Payment is already in status ${existing.status}`);
  }

  if (input.outcome === 'FAIL') {
    const failed = await prisma.payment.update({
      where: { id: existing.id },
      data: { status: PaymentStatus.FAILED },
    });

    await recordAuditLog({
      userId: actor.id,
      action: 'DEMO_PAYMENT_FAILED',
      entityType: 'Payment',
      entityId: existing.id,
      ipAddress,
    });

    return { payment: failed, commission: null };
  }

  const payRef = `DEMO-PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const result = await prisma.$transaction(async (tx) => {
    const captured = await tx.payment.update({
      where: { id: existing.id },
      data: {
        status: PaymentStatus.CAPTURED,
        gatewayPaymentId: payRef,
        gatewaySignature: 'DEMO-SIMULATED-SIGNATURE',
        paidAt: new Date(),
      },
    });

    if (existing.booking.status !== BookingStatus.PAYMENT_COMPLETED) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: { status: BookingStatus.PAYMENT_COMPLETED },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: existing.bookingId,
          fromStatus: existing.booking.status,
          toStatus: BookingStatus.PAYMENT_COMPLETED,
          changedByUserId: actor.id,
          note: `Demo payment captured (ref: ${payRef})`,
        },
      });
    }

    let commission = existing.booking.commission;
    if (!commission && existing.booking.assignedWorkerId) {
      const config = await tx.commissionConfig.findFirst({
        where: { isDefault: true, isActive: true },
      });
      if (config) {
        const gross = new Decimal(captured.grossAmount);
        const hundred = new Decimal(100);
        const workerEarning = gross
          .times(config.workerPercent)
          .div(hundred)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        const franchiseEarning = gross
          .times(config.franchisePercent)
          .div(hundred)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        const platformEarning = gross.minus(workerEarning).minus(franchiseEarning);

        commission = await tx.commissionTransaction.create({
          data: {
            bookingId: existing.bookingId,
            workerId: existing.booking.assignedWorkerId,
            franchiseId: existing.booking.franchiseId,
            grossAmount: gross,
            taxAmount: captured.taxAmount,
            gatewayFee: captured.gatewayFee,
            workerPercent: config.workerPercent,
            franchisePercent: config.franchisePercent,
            platformPercent: config.platformPercent,
            workerEarning,
            franchiseEarning,
            platformEarning,
          },
        });
      }
    }

    return { payment: captured, commission };
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'DEMO_PAYMENT_CAPTURED',
    entityType: 'Payment',
    entityId: existing.id,
    newValues: {
      gatewayPaymentId: payRef,
      commissionId: result.commission?.id || null,
    },
    ipAddress,
  });

  return result;
}

// -----------------------------------------------------------------------------
// 2. COMMISSION CONFIG & TRANSACTIONS
// -----------------------------------------------------------------------------

async function listCommissionConfigs() {
  return prisma.commissionConfig.findMany({
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  });
}

async function createCommissionConfig(input, actorUserId, ipAddress) {
  assertPercentSumEquals100(
    input.workerPercent,
    input.franchisePercent,
    input.platformPercent
  );

  const existing = await prisma.commissionConfig.findUnique({
    where: { name: input.name },
  });
  if (existing) {
    throw new ConflictError(`Commission config "${input.name}" already exists`);
  }

  const created = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.commissionConfig.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.commissionConfig.create({
      data: {
        name: input.name,
        workerPercent: new Decimal(input.workerPercent),
        franchisePercent: new Decimal(input.franchisePercent),
        platformPercent: new Decimal(input.platformPercent),
        taxPercent: new Decimal(input.taxPercent),
        gatewayFeePercent: new Decimal(input.gatewayFeePercent),
        isDefault: input.isDefault,
      },
    });
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'COMMISSION_CONFIG_CREATED',
    entityType: 'CommissionConfig',
    entityId: created.id,
    newValues: { name: created.name, isDefault: created.isDefault },
    ipAddress,
  });

  return created;
}

async function updateCommissionConfig(id, input, actorUserId, ipAddress) {
  const existing = await prisma.commissionConfig.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Commission config not found');
  }

  const nextWorker = input.workerPercent ?? existing.workerPercent;
  const nextFranchise = input.franchisePercent ?? existing.franchisePercent;
  const nextPlatform = input.platformPercent ?? existing.platformPercent;
  assertPercentSumEquals100(nextWorker, nextFranchise, nextPlatform);

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.commissionConfig.updateMany({
        where: { id: { not: id }, isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.commissionConfig.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.workerPercent !== undefined
          ? { workerPercent: new Decimal(input.workerPercent) }
          : {}),
        ...(input.franchisePercent !== undefined
          ? { franchisePercent: new Decimal(input.franchisePercent) }
          : {}),
        ...(input.platformPercent !== undefined
          ? { platformPercent: new Decimal(input.platformPercent) }
          : {}),
        ...(input.taxPercent !== undefined
          ? { taxPercent: new Decimal(input.taxPercent) }
          : {}),
        ...(input.gatewayFeePercent !== undefined
          ? { gatewayFeePercent: new Decimal(input.gatewayFeePercent) }
          : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'COMMISSION_CONFIG_UPDATED',
    entityType: 'CommissionConfig',
    entityId: id,
    ipAddress,
  });

  return updated;
}

async function listCommissionTransactions(query, actor) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (actor.role === RoleName.WORKER) {
    const worker = await prisma.worker.findUnique({ where: { userId: actor.id } });
    if (!worker) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.workerId = worker.id;
  } else if (
    actor.role === RoleName.FRANCHISE_ADMIN ||
    actor.role === RoleName.FRANCHISE_STAFF
  ) {
    if (!actor.franchiseId) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.franchiseId = actor.franchiseId;
  } else if (actor.role === RoleName.SUPER_ADMIN) {
    if (query.franchiseId) where.franchiseId = String(query.franchiseId);
    if (query.workerId) where.workerId = String(query.workerId);
  }

  const [items, total] = await Promise.all([
    prisma.commissionTransaction.findMany({
      where,
      include: {
        booking: { select: { id: true, bookingNumber: true, completedAt: true } },
        worker: { include: { user: { select: { fullName: true } } } },
        franchise: { select: { id: true, franchiseCode: true, businessName: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.commissionTransaction.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function calculateCommissionForBooking(bookingId, configId, actor, ipAddress) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { payment: true, commission: true },
  });

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }
  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    booking.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Cannot calculate commission for another franchise booking');
  }
  if (!booking.assignedWorkerId) {
    throw new BadRequestError('Booking has no assigned worker');
  }
  if (!booking.payment || booking.payment.status !== PaymentStatus.CAPTURED) {
    throw new BadRequestError('Commission requires a CAPTURED payment');
  }
  if (booking.commission) {
    throw new ConflictError('Commission transaction already exists for this booking');
  }

  const config = configId
    ? await prisma.commissionConfig.findUnique({ where: { id: configId } })
    : await prisma.commissionConfig.findFirst({
        where: { isDefault: true, isActive: true },
      });

  if (!config || !config.isActive) {
    throw new NotFoundError('Active commission configuration not found');
  }

  const gross = new Decimal(booking.payment.grossAmount);
  const hundred = new Decimal(100);
  const workerEarning = gross
    .times(config.workerPercent)
    .div(hundred)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const franchiseEarning = gross
    .times(config.franchisePercent)
    .div(hundred)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const platformEarning = gross.minus(workerEarning).minus(franchiseEarning);

  const txRecord = await prisma.commissionTransaction.create({
    data: {
      bookingId: booking.id,
      workerId: booking.assignedWorkerId,
      franchiseId: booking.franchiseId,
      grossAmount: gross,
      taxAmount: booking.payment.taxAmount,
      gatewayFee: booking.payment.gatewayFee,
      workerPercent: config.workerPercent,
      franchisePercent: config.franchisePercent,
      platformPercent: config.platformPercent,
      workerEarning,
      franchiseEarning,
      platformEarning,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'COMMISSION_CALCULATED',
    entityType: 'CommissionTransaction',
    entityId: txRecord.id,
    newValues: {
      bookingId: booking.id,
      workerEarning: String(workerEarning),
      franchiseEarning: String(franchiseEarning),
      platformEarning: String(platformEarning),
    },
    ipAddress,
  });

  return txRecord;
}

// -----------------------------------------------------------------------------
// 3. FRANCHISE SETTLEMENTS
// -----------------------------------------------------------------------------

async function listSettlements(query, actor) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) {
    if (!actor.franchiseId) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.franchiseId = actor.franchiseId;
  } else if (actor.role === RoleName.SUPER_ADMIN && query.franchiseId) {
    where.franchiseId = String(query.franchiseId);
  }

  if (query.status) where.status = String(query.status);

  const [items, total] = await Promise.all([
    prisma.franchiseSettlement.findMany({
      where,
      include: {
        franchise: { select: { id: true, franchiseCode: true, businessName: true } },
        _count: { select: { commissions: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.franchiseSettlement.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getSettlementById(id, actor) {
  const settlement = await prisma.franchiseSettlement.findUnique({
    where: { id },
    include: {
      franchise: { select: { id: true, franchiseCode: true, businessName: true } },
      commissions: {
        include: {
          booking: { select: { id: true, bookingNumber: true } },
        },
      },
    },
  });

  if (!settlement) {
    throw new NotFoundError('Franchise settlement not found');
  }
  if (
    actor.role !== RoleName.SUPER_ADMIN &&
    settlement.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Access denied to another franchise settlement');
  }

  return settlement;
}

async function createSettlement(input, actorUserId, ipAddress) {
  const periodStart = new Date(input.periodStart);
  const periodEnd = new Date(input.periodEnd);
  if (periodStart >= periodEnd) {
    throw new BadRequestError('periodStart must be earlier than periodEnd');
  }

  const franchise = await prisma.franchise.findUnique({ where: { id: input.franchiseId } });
  if (!franchise) {
    throw new NotFoundError('Franchise not found');
  }

  const settlement = await prisma.$transaction(async (tx) => {
    const eligible = await tx.commissionTransaction.findMany({
      where: {
        franchiseId: input.franchiseId,
        settlementId: null,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
    });

    if (eligible.length === 0) {
      throw new BadRequestError('No unsettled commission transactions found in this period');
    }

    let totalGross = new Decimal(0);
    let totalEarned = new Decimal(0);
    for (const c of eligible) {
      totalGross = totalGross.plus(c.grossAmount);
      totalEarned = totalEarned.plus(c.franchiseEarning);
    }

    const created = await tx.franchiseSettlement.create({
      data: {
        franchiseId: input.franchiseId,
        periodStart,
        periodEnd,
        totalGross,
        totalEarned,
        status: SettlementStatus.PENDING,
      },
    });

    const updated = await tx.commissionTransaction.updateMany({
      where: {
        id: { in: eligible.map((e) => e.id) },
        settlementId: null,
      },
      data: { settlementId: created.id },
    });

    if (updated.count !== eligible.length) {
      throw new ConflictError('Concurrent settlement detected; please retry');
    }

    return tx.franchiseSettlement.findUnique({
      where: { id: created.id },
      include: { _count: { select: { commissions: true } } },
    });
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'FRANCHISE_SETTLEMENT_CREATED',
    entityType: 'FranchiseSettlement',
    entityId: settlement.id,
    newValues: {
      franchiseId: input.franchiseId,
      totalEarned: String(settlement.totalEarned),
    },
    ipAddress,
  });

  return settlement;
}

async function updateSettlementStatus(id, input, actorUserId, ipAddress) {
  const existing = await prisma.franchiseSettlement.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Franchise settlement not found');
  }

  const allowed = ALLOWED_SETTLEMENT_TRANSITIONS[existing.status] || [];
  if (!allowed.includes(input.status)) {
    throw new BadRequestError(
      `Invalid settlement transition from ${existing.status} to ${input.status}`
    );
  }

  const updated = await prisma.franchiseSettlement.update({
    where: { id },
    data: {
      status: input.status,
      ...(input.referenceNo ? { referenceNo: input.referenceNo } : {}),
      ...(input.status === SettlementStatus.SETTLED ? { settledAt: new Date() } : {}),
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: 'FRANCHISE_SETTLEMENT_STATUS_UPDATED',
    entityType: 'FranchiseSettlement',
    entityId: id,
    oldValues: { status: existing.status },
    newValues: { status: updated.status },
    ipAddress,
  });

  return updated;
}

// -----------------------------------------------------------------------------
// 4. WORKER PAYOUTS
// -----------------------------------------------------------------------------

async function listPayouts(query, actor) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (actor.role === RoleName.WORKER) {
    const worker = await prisma.worker.findUnique({ where: { userId: actor.id } });
    if (!worker) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.workerId = worker.id;
  } else if (
    actor.role === RoleName.FRANCHISE_ADMIN ||
    actor.role === RoleName.FRANCHISE_STAFF
  ) {
    if (!actor.franchiseId) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.worker = { franchiseId: actor.franchiseId };
  } else if (actor.role === RoleName.SUPER_ADMIN && query.workerId) {
    where.workerId = String(query.workerId);
  }

  if (query.status) where.status = String(query.status);

  const [items, total] = await Promise.all([
    prisma.workerPayout.findMany({
      where,
      include: {
        worker: { include: { user: { select: { fullName: true, phone: true } } } },
        _count: { select: { commissions: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.workerPayout.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getPayoutById(id, actor) {
  const payout = await prisma.workerPayout.findUnique({
    where: { id },
    include: {
      worker: {
        include: { user: { select: { id: true, fullName: true, phone: true } } },
      },
      commissions: {
        include: { booking: { select: { id: true, bookingNumber: true } } },
      },
    },
  });

  if (!payout) {
    throw new NotFoundError('Worker payout not found');
  }
  if (actor.role === RoleName.SUPER_ADMIN) return payout;
  if (actor.role === RoleName.WORKER && payout.worker.userId === actor.id) return payout;
  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    actor.franchiseId &&
    payout.worker.franchiseId === actor.franchiseId
  ) {
    return payout;
  }

  throw new ForbiddenError('Access denied to this worker payout');
}

async function createPayout(input, actor, ipAddress) {
  const worker = await prisma.worker.findUnique({ where: { id: input.workerId } });
  if (!worker) {
    throw new NotFoundError('Worker not found');
  }

  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    worker.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Cannot create payout for a worker in another franchise');
  }

  const payout = await prisma.$transaction(async (tx) => {
    const eligible = await tx.commissionTransaction.findMany({
      where: {
        workerId: input.workerId,
        workerPayoutId: null,
      },
    });

    if (eligible.length === 0) {
      throw new BadRequestError('No unpaid commission earnings found for this worker');
    }

    let totalAmount = new Decimal(0);
    for (const c of eligible) {
      totalAmount = totalAmount.plus(c.workerEarning);
    }

    const created = await tx.workerPayout.create({
      data: {
        workerId: input.workerId,
        amount: totalAmount,
        status: PayoutStatus.PENDING,
        note: input.note,
      },
    });

    const updated = await tx.commissionTransaction.updateMany({
      where: {
        id: { in: eligible.map((e) => e.id) },
        workerPayoutId: null,
      },
      data: { workerPayoutId: created.id },
    });

    if (updated.count !== eligible.length) {
      throw new ConflictError('Concurrent payout detected; please retry');
    }

    return tx.workerPayout.findUnique({
      where: { id: created.id },
      include: { _count: { select: { commissions: true } } },
    });
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_PAYOUT_CREATED',
    entityType: 'WorkerPayout',
    entityId: payout.id,
    newValues: { workerId: input.workerId, amount: String(payout.amount) },
    ipAddress,
  });

  return payout;
}

async function updatePayoutStatus(id, input, actor, ipAddress) {
  const existing = await prisma.workerPayout.findUnique({
    where: { id },
    include: { worker: true },
  });
  if (!existing) {
    throw new NotFoundError('Worker payout not found');
  }

  if (
    (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) &&
    existing.worker.franchiseId !== actor.franchiseId
  ) {
    throw new ForbiddenError('Cannot update payout for a worker in another franchise');
  }

  const allowed = ALLOWED_PAYOUT_TRANSITIONS[existing.status] || [];
  if (!allowed.includes(input.status)) {
    throw new BadRequestError(
      `Invalid payout status transition from ${existing.status} to ${input.status}`
    );
  }

  const updated = await prisma.workerPayout.update({
    where: { id },
    data: {
      status: input.status,
      ...(input.referenceNo ? { referenceNo: input.referenceNo } : {}),
      ...(input.note ? { note: input.note } : {}),
      ...(input.status === PayoutStatus.PAID ? { paidAt: new Date() } : {}),
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'WORKER_PAYOUT_STATUS_UPDATED',
    entityType: 'WorkerPayout',
    entityId: id,
    oldValues: { status: existing.status },
    newValues: { status: updated.status },
    ipAddress,
  });

  return updated;
}

module.exports = {
  listPayments,
  getPaymentById,
  createPayment,
  updatePaymentStatus,
  initiateDemoPayment,
  confirmDemoPayment,
  listCommissionConfigs,
  createCommissionConfig,
  updateCommissionConfig,
  listCommissionTransactions,
  calculateCommissionForBooking,
  listSettlements,
  getSettlementById,
  createSettlement,
  updateSettlementStatus,
  listPayouts,
  getPayoutById,
  createPayout,
  updatePayoutStatus,
};
