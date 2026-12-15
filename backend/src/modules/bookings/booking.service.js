const crypto = require('crypto');
const {
  AssignmentMode,
  AssignmentStatus,
  BookingStatus,
  DayOfWeek,
  NotificationChannel,
  RoleName,
  VerificationStatus,
} = require('@prisma/client');
const { prisma } = require('../../config/database');
const { recordAuditLog } = require('../../utils/audit');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} = require('../../utils/errors');
const { buildPaginationMeta, parsePagination } = require('../../utils/response');

const DAY_INDEX_TO_ENUM = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

const ACTIVE_BOOKING_STATUSES = [
  BookingStatus.ASSIGNED,
  BookingStatus.ACCEPTED,
  BookingStatus.ON_THE_WAY,
  BookingStatus.IN_PROGRESS,
];

const CANCELLABLE_STATUSES = [
  BookingStatus.PENDING,
  BookingStatus.ASSIGNED,
  BookingStatus.ACCEPTED,
  BookingStatus.ON_THE_WAY,
];

const ALLOWED_WORKER_TRANSITIONS = {
  [BookingStatus.ACCEPTED]: [BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS],
  [BookingStatus.ON_THE_WAY]: [BookingStatus.IN_PROGRESS],
  [BookingStatus.IN_PROGRESS]: [BookingStatus.COMPLETED],
};

function formatTimeHHMM(date) {
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function generateBookingNumber() {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `TH-${year}-${suffix}`;
}

async function createNotification(tx, { userId, title, titleMl, body, bodyMl, data }) {
  return tx.notification.create({
    data: {
      userId,
      channel: NotificationChannel.IN_APP,
      title,
      titleMl,
      body,
      bodyMl,
      data,
      sentAt: new Date(),
    },
  });
}

async function getAuthorizedBookingOrThrow(bookingId, actor) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: {
        include: {
          user: { select: { id: true, fullName: true, phone: true } },
        },
      },
      territory: { select: { id: true, code: true, name: true } },
      franchise: {
        select: { id: true, franchiseCode: true, businessName: true, ownerUserId: true },
      },
      ward: { select: { id: true, wardNumber: true, name: true } },
      service: {
        include: { category: { select: { id: true, name: true, nameMl: true } } },
      },
      assignedWorker: {
        include: {
          user: { select: { id: true, fullName: true, phone: true } },
        },
      },
      assignments: {
        include: {
          worker: {
            include: {
              user: { select: { id: true, fullName: true, phone: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!booking) {
    throw new NotFoundError('Booking not found');
  }

  if (actor.role === RoleName.SUPER_ADMIN) {
    return booking;
  }

  if (actor.role === RoleName.CUSTOMER) {
    if (booking.customer.userId !== actor.id) {
      throw new ForbiddenError('Access denied: booking belongs to another customer');
    }
    return booking;
  }

  if (actor.role === RoleName.WORKER) {
    const worker = await prisma.worker.findUnique({ where: { userId: actor.id } });
    const isAssigned = worker && booking.assignedWorkerId === worker.id;
    const hasOffer =
      worker && booking.assignments.some((a) => a.workerId === worker.id);
    if (!isAssigned && !hasOffer) {
      throw new ForbiddenError('Access denied: booking is not assigned to you');
    }
    return booking;
  }

  if (actor.role === RoleName.FRANCHISE_ADMIN || actor.role === RoleName.FRANCHISE_STAFF) {
    if (!actor.franchiseId || booking.franchiseId !== actor.franchiseId) {
      throw new ForbiddenError('Access denied: booking belongs to another franchise');
    }
    return booking;
  }

  throw new ForbiddenError('Access denied');
}

async function assertWorkerEligibility(tx, workerId, booking) {
  // Row-level lock on worker inside transaction to prevent concurrent double-booking
  await tx.$queryRaw`SELECT id FROM "Worker" WHERE id = ${workerId}::uuid FOR UPDATE`;

  const worker = await tx.worker.findUnique({
    where: { id: workerId },
    include: {
      user: { select: { id: true, fullName: true, isActive: true } },
      workerServices: {
        where: { serviceId: booking.serviceId, isActive: true },
      },
      availability: true,
    },
  });

  if (!worker) {
    throw new NotFoundError('Worker not found');
  }
  if (!worker.user.isActive || worker.verificationStatus !== VerificationStatus.APPROVED) {
    throw new BadRequestError('Worker must be active and approved');
  }
  if (
    worker.franchiseId !== booking.franchiseId ||
    worker.territoryId !== booking.territoryId
  ) {
    throw new BadRequestError('Worker does not belong to the booking franchise/territory');
  }
  if (worker.workerServices.length === 0) {
    throw new BadRequestError('Worker is not assigned to the requested active service');
  }

  // Availability check if worker has configured schedules
  if (worker.availability.length > 0) {
    const startDay = DAY_INDEX_TO_ENUM[booking.scheduledStart.getUTCDay()];
    const slot = worker.availability.find((a) => a.dayOfWeek === startDay);
    if (!slot || !slot.isEnabled) {
      throw new BadRequestError(`Worker is not available on ${startDay}`);
    }
    const reqStart = formatTimeHHMM(booking.scheduledStart);
    const reqEnd = formatTimeHHMM(booking.scheduledEnd);
    if (reqStart < slot.startTime || reqEnd > slot.endTime) {
      throw new BadRequestError(
        `Worker availability on ${startDay} is ${slot.startTime}-${slot.endTime}`
      );
    }
  }

  // Conflicting booking check
  const conflict = await tx.booking.findFirst({
    where: {
      id: { not: booking.id },
      assignedWorkerId: workerId,
      status: { in: ACTIVE_BOOKING_STATUSES },
      scheduledStart: { lt: booking.scheduledEnd },
      scheduledEnd: { gt: booking.scheduledStart },
    },
  });

  if (conflict) {
    throw new ConflictError('Worker has a conflicting booking during this time slot');
  }

  return worker;
}

// -----------------------------------------------------------------------------
// CUSTOMER & GENERAL BOOKING MANAGEMENT
// -----------------------------------------------------------------------------

async function createBooking(input, actor, ipAddress) {
  const customer = await prisma.customer.findUnique({
    where: { userId: actor.id },
    include: { user: { select: { id: true, isActive: true, fullName: true } } },
  });
  if (!customer || !customer.user.isActive) {
    throw new NotFoundError('Active customer profile not found');
  }

  const service = await prisma.service.findUnique({
    where: { id: input.serviceId },
    include: { category: true },
  });
  if (!service || !service.isActive || !service.category.isActive) {
    throw new BadRequestError('Selected service is not available');
  }

  const territory = await prisma.territory.findUnique({
    where: { id: input.territoryId },
    include: { franchise: true },
  });
  if (!territory || !territory.isActive) {
    throw new BadRequestError('Selected territory is not active');
  }
  if (!territory.franchise || !territory.franchise.isActive) {
    throw new BadRequestError('No active franchise is assigned to this territory');
  }

  if (input.wardId) {
    const ward = await prisma.ward.findUnique({ where: { id: input.wardId } });
    if (!ward || ward.territoryId !== territory.id) {
      throw new BadRequestError('Selected ward does not belong to the chosen territory');
    }
  }

  const scheduledStart = new Date(input.scheduledStart);
  const scheduledEnd = input.scheduledEnd
    ? new Date(input.scheduledEnd)
    : new Date(scheduledStart.getTime() + service.estimatedMins * 60 * 1000);

  if (Number.isNaN(scheduledStart.getTime()) || Number.isNaN(scheduledEnd.getTime())) {
    throw new BadRequestError('Invalid booking schedule dates');
  }
  if (scheduledStart >= scheduledEnd) {
    throw new BadRequestError('scheduledStart must be earlier than scheduledEnd');
  }

  const booking = await prisma.$transaction(async (tx) => {
    let quotedAmount = service.basePrice;
    let initialStatus = BookingStatus.PENDING;
    let assignedWorkerId = null;

    if (input.workerId) {
      const workerService = await tx.workerService.findUnique({
        where: {
          workerId_serviceId: { workerId: input.workerId, serviceId: service.id },
        },
      });
      if (workerService?.customPrice !== null && workerService?.customPrice !== undefined) {
        quotedAmount = workerService.customPrice;
      }
    }

    const created = await tx.booking.create({
      data: {
        bookingNumber: generateBookingNumber(),
        customerId: customer.id,
        territoryId: territory.id,
        franchiseId: territory.franchise.id,
        wardId: input.wardId,
        serviceId: service.id,
        assignedWorkerId,
        assignmentMode: input.workerId
          ? AssignmentMode.CUSTOMER_SELECTED
          : input.assignmentMode,
        status: initialStatus,
        isImmediate: input.isImmediate,
        scheduledStart,
        scheduledEnd,
        serviceAddress: input.serviceAddress,
        landmark: input.landmark,
        latitude: input.latitude,
        longitude: input.longitude,
        requirementsNote: input.requirementsNote,
        quotedAmount,
      },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId: created.id,
        fromStatus: null,
        toStatus: BookingStatus.PENDING,
        changedByUserId: actor.id,
        note: 'Booking created by customer',
      },
    });

    if (input.workerId) {
      const eligibleWorker = await assertWorkerEligibility(tx, input.workerId, created);

      await tx.bookingAssignment.create({
        data: {
          bookingId: created.id,
          workerId: eligibleWorker.id,
          status: AssignmentStatus.OFFERED,
          assignedByRole: actor.role,
          assignedById: actor.id,
          note: 'Customer requested specific worker',
        },
      });

      await tx.booking.update({
        where: { id: created.id },
        data: {
          assignedWorkerId: eligibleWorker.id,
          status: BookingStatus.ASSIGNED,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: created.id,
          fromStatus: BookingStatus.PENDING,
          toStatus: BookingStatus.ASSIGNED,
          changedByUserId: actor.id,
          note: 'Assigned to customer-selected worker',
        },
      });

      await createNotification(tx, {
        userId: eligibleWorker.userId,
        title: 'New Job Request',
        body: `You have a new booking request (${created.bookingNumber}).`,
        data: { bookingId: created.id, bookingNumber: created.bookingNumber },
      });
    }

    await createNotification(tx, {
      userId: territory.franchise.ownerUserId,
      title: 'New Booking Received',
      body: `Booking ${created.bookingNumber} created in your territory.`,
      data: { bookingId: created.id, bookingNumber: created.bookingNumber },
    });

    return tx.booking.findUnique({
      where: { id: created.id },
      include: {
        service: { select: { id: true, name: true, nameMl: true } },
        territory: { select: { id: true, code: true, name: true } },
        franchise: { select: { id: true, franchiseCode: true, businessName: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'BOOKING_CREATED',
    entityType: 'Booking',
    entityId: booking.id,
    newValues: { bookingNumber: booking.bookingNumber, status: booking.status },
    ipAddress,
  });

  return booking;
}

async function listBookings(query, actor) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (actor.role === RoleName.CUSTOMER) {
    const customer = await prisma.customer.findUnique({ where: { userId: actor.id } });
    if (!customer) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.customerId = customer.id;
  } else if (actor.role === RoleName.WORKER) {
    const worker = await prisma.worker.findUnique({ where: { userId: actor.id } });
    if (!worker) return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    where.OR = [
      { assignedWorkerId: worker.id },
      { assignments: { some: { workerId: worker.id } } },
    ];
  } else if (
    actor.role === RoleName.FRANCHISE_ADMIN ||
    actor.role === RoleName.FRANCHISE_STAFF
  ) {
    if (!actor.franchiseId) {
      return { items: [], meta: buildPaginationMeta(page, limit, 0) };
    }
    where.franchiseId = actor.franchiseId;
  } else if (actor.role === RoleName.SUPER_ADMIN) {
    if (query.franchiseId) where.franchiseId = String(query.franchiseId);
    if (query.territoryId) where.territoryId = String(query.territoryId);
  }

  if (query.status) {
    where.status = String(query.status);
  }
  if (query.unassignedOnly === 'true') {
    where.assignedWorkerId = null;
    where.status = BookingStatus.PENDING;
  }
  if (query.fromDate || query.toDate) {
    where.scheduledStart = {};
    if (query.fromDate) where.scheduledStart.gte = new Date(String(query.fromDate));
    if (query.toDate) where.scheduledStart.lte = new Date(String(query.toDate));
  }

  const [items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: {
        service: { select: { id: true, name: true, nameMl: true } },
        territory: { select: { id: true, code: true, name: true } },
        customer: { include: { user: { select: { fullName: true, phone: true } } } },
        assignedWorker: {
          include: { user: { select: { fullName: true, phone: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(page, limit, total) };
}

async function getBookingById(id, actor) {
  return getAuthorizedBookingOrThrow(id, actor);
}

async function updateBooking(id, input, actor, ipAddress) {
  const existing = await getAuthorizedBookingOrThrow(id, actor);

  if (
    existing.status !== BookingStatus.PENDING &&
    existing.status !== BookingStatus.ASSIGNED
  ) {
    throw new BadRequestError('Booking can only be updated while PENDING or ASSIGNED');
  }

  const scheduledStart = input.scheduledStart
    ? new Date(input.scheduledStart)
    : existing.scheduledStart;
  const scheduledEnd = input.scheduledEnd
    ? new Date(input.scheduledEnd)
    : existing.scheduledEnd;

  if (scheduledStart >= scheduledEnd) {
    throw new BadRequestError('scheduledStart must be earlier than scheduledEnd');
  }

  const updated = await prisma.booking.update({
    where: { id },
    data: {
      ...(input.serviceAddress !== undefined ? { serviceAddress: input.serviceAddress } : {}),
      ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
      ...(input.requirementsNote !== undefined
        ? { requirementsNote: input.requirementsNote }
        : {}),
      scheduledStart,
      scheduledEnd,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'BOOKING_UPDATED',
    entityType: 'Booking',
    entityId: id,
    ipAddress,
  });

  return updated;
}

async function cancelBooking(id, reason, actor, ipAddress) {
  const existing = await getAuthorizedBookingOrThrow(id, actor);

  if (!CANCELLABLE_STATUSES.includes(existing.status)) {
    throw new BadRequestError(
      `Booking cannot be cancelled in status ${existing.status}`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const cancelled = await tx.booking.update({
      where: { id },
      data: {
        status: BookingStatus.CANCELLED,
        cancellationReason: reason,
        cancelledByUserId: actor.id,
      },
    });

    await tx.bookingAssignment.updateMany({
      where: {
        bookingId: id,
        status: { in: [AssignmentStatus.OFFERED, AssignmentStatus.ACCEPTED] },
      },
      data: { status: AssignmentStatus.CANCELLED, respondedAt: new Date() },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId: id,
        fromStatus: existing.status,
        toStatus: BookingStatus.CANCELLED,
        changedByUserId: actor.id,
        note: reason,
      },
    });

    if (existing.assignedWorker?.userId) {
      await createNotification(tx, {
        userId: existing.assignedWorker.userId,
        title: 'Booking Cancelled',
        body: `Booking ${existing.bookingNumber} was cancelled: ${reason}`,
        data: { bookingId: id },
      });
    }

    return cancelled;
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'BOOKING_CANCELLED',
    entityType: 'Booking',
    entityId: id,
    oldValues: { status: existing.status },
    newValues: { status: BookingStatus.CANCELLED, reason },
    ipAddress,
  });

  return updated;
}

// -----------------------------------------------------------------------------
// ELIGIBLE WORKERS & BOOKING ASSIGNMENT
// -----------------------------------------------------------------------------

async function findEligibleWorkers(bookingId, actor) {
  const booking = await getAuthorizedBookingOrThrow(bookingId, actor);
  const startDay = DAY_INDEX_TO_ENUM[booking.scheduledStart.getUTCDay()];
  const reqStart = formatTimeHHMM(booking.scheduledStart);
  const reqEnd = formatTimeHHMM(booking.scheduledEnd);

  const candidates = await prisma.worker.findMany({
    where: {
      franchiseId: booking.franchiseId,
      territoryId: booking.territoryId,
      verificationStatus: VerificationStatus.APPROVED,
      user: { isActive: true },
      workerServices: {
        some: { serviceId: booking.serviceId, isActive: true },
      },
    },
    include: {
      user: { select: { id: true, fullName: true, phone: true } },
      workerServices: {
        where: { serviceId: booking.serviceId, isActive: true },
      },
      availability: true,
      bookings: {
        where: {
          id: { not: booking.id },
          status: { in: ACTIVE_BOOKING_STATUSES },
          scheduledStart: { lt: booking.scheduledEnd },
          scheduledEnd: { gt: booking.scheduledStart },
        },
        select: { id: true },
      },
    },
  });

  return candidates.filter((w) => {
    if (w.bookings.length > 0) return false;
    if (w.availability.length > 0) {
      const slot = w.availability.find((a) => a.dayOfWeek === startDay);
      if (!slot || !slot.isEnabled) return false;
      if (reqStart < slot.startTime || reqEnd > slot.endTime) return false;
    }
    return true;
  });
}

async function assignWorkerToBooking(bookingId, input, actor, ipAddress) {
  const existing = await getAuthorizedBookingOrThrow(bookingId, actor);

  if (
    existing.status !== BookingStatus.PENDING &&
    existing.status !== BookingStatus.ASSIGNED &&
    existing.status !== BookingStatus.REJECTED
  ) {
    throw new BadRequestError(
      `Cannot assign worker when booking is in status ${existing.status}`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const worker = await assertWorkerEligibility(tx, input.workerId, existing);

    // Cancel any previous open assignments
    await tx.bookingAssignment.updateMany({
      where: {
        bookingId,
        status: { in: [AssignmentStatus.OFFERED, AssignmentStatus.ACCEPTED] },
      },
      data: { status: AssignmentStatus.CANCELLED, respondedAt: new Date() },
    });

    await tx.bookingAssignment.upsert({
      where: {
        bookingId_workerId: { bookingId, workerId: input.workerId },
      },
      update: {
        status: AssignmentStatus.OFFERED,
        assignedByRole: actor.role,
        assignedById: actor.id,
        note: input.note,
        respondedAt: null,
      },
      create: {
        bookingId,
        workerId: input.workerId,
        status: AssignmentStatus.OFFERED,
        assignedByRole: actor.role,
        assignedById: actor.id,
        note: input.note,
      },
    });

    const booking = await tx.booking.update({
      where: { id: bookingId },
      data: {
        assignedWorkerId: input.workerId,
        assignmentMode: AssignmentMode.FRANCHISE_MANUAL,
        status: BookingStatus.ASSIGNED,
      },
      include: {
        assignedWorker: {
          include: { user: { select: { id: true, fullName: true, phone: true } } },
        },
        assignments: { orderBy: { createdAt: 'desc' } },
      },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId,
        fromStatus: existing.status,
        toStatus: BookingStatus.ASSIGNED,
        changedByUserId: actor.id,
        note: input.note || 'Worker assigned',
      },
    });

    await createNotification(tx, {
      userId: worker.userId,
      title: 'New Job Assigned',
      body: `You have been assigned booking ${existing.bookingNumber}.`,
      data: { bookingId, bookingNumber: existing.bookingNumber },
    });

    return booking;
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'BOOKING_WORKER_ASSIGNED',
    entityType: 'Booking',
    entityId: bookingId,
    newValues: { workerId: input.workerId },
    ipAddress,
  });

  return updated;
}

// -----------------------------------------------------------------------------
// WORKER ASSIGNMENT RESPONSE & PROGRESS
// -----------------------------------------------------------------------------

async function respondToAssignment(bookingId, input, actor, ipAddress) {
  const existing = await getAuthorizedBookingOrThrow(bookingId, actor);
  const worker = await prisma.worker.findUnique({ where: { userId: actor.id } });
  if (!worker) {
    throw new NotFoundError('Worker profile not found');
  }

  const assignment = await prisma.bookingAssignment.findUnique({
    where: { bookingId_workerId: { bookingId, workerId: worker.id } },
  });
  if (!assignment || assignment.status !== AssignmentStatus.OFFERED) {
    throw new BadRequestError('No pending job offer found for this worker');
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.action === 'ACCEPT') {
      await tx.bookingAssignment.update({
        where: { id: assignment.id },
        data: { status: AssignmentStatus.ACCEPTED, respondedAt: new Date(), note: input.note },
      });

      const booking = await tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.ACCEPTED, assignedWorkerId: worker.id },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          fromStatus: existing.status,
          toStatus: BookingStatus.ACCEPTED,
          changedByUserId: actor.id,
          note: input.note || 'Worker accepted booking',
        },
      });

      await createNotification(tx, {
        userId: existing.customer.userId,
        title: 'Booking Confirmed',
        body: `Your booking ${existing.bookingNumber} has been accepted by the service provider.`,
        data: { bookingId },
      });

      return booking;
    }

    // REJECT
    await tx.bookingAssignment.update({
      where: { id: assignment.id },
      data: { status: AssignmentStatus.REJECTED, respondedAt: new Date(), note: input.note },
    });

    const booking = await tx.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.PENDING, assignedWorkerId: null },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId,
        fromStatus: existing.status,
        toStatus: BookingStatus.REJECTED,
        changedByUserId: actor.id,
        note: input.note || 'Worker rejected booking',
      },
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId,
        fromStatus: BookingStatus.REJECTED,
        toStatus: BookingStatus.PENDING,
        changedByUserId: actor.id,
        note: 'Returned to PENDING for reassignment',
      },
    });

    await createNotification(tx, {
      userId: existing.franchise.ownerUserId,
      title: 'Worker Rejected Assignment',
      body: `Booking ${existing.bookingNumber} was rejected and requires reassignment.`,
      data: { bookingId },
    });

    return booking;
  });

  await recordAuditLog({
    userId: actor.id,
    action: `BOOKING_ASSIGNMENT_${input.action}`,
    entityType: 'Booking',
    entityId: bookingId,
    ipAddress,
  });

  return updated;
}

async function updateWorkerProgress(bookingId, input, actor, ipAddress) {
  const existing = await getAuthorizedBookingOrThrow(bookingId, actor);
  const worker = await prisma.worker.findUnique({ where: { userId: actor.id } });
  if (!worker || existing.assignedWorkerId !== worker.id) {
    throw new ForbiddenError('Only the assigned worker can update job progress');
  }

  const allowedNext = ALLOWED_WORKER_TRANSITIONS[existing.status] || [];
  if (!allowedNext.includes(input.status)) {
    throw new BadRequestError(
      `Invalid status transition from ${existing.status} to ${input.status}`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const data = {
      status: input.status,
    };

    if (input.status === BookingStatus.COMPLETED) {
      data.completedAt = new Date();
      data.finalAmount = input.finalAmount ?? existing.quotedAmount;
      await tx.worker.update({
        where: { id: worker.id },
        data: { completedJobs: { increment: 1 } },
      });
    }

    const booking = await tx.booking.update({
      where: { id: bookingId },
      data,
    });

    await tx.bookingStatusHistory.create({
      data: {
        bookingId,
        fromStatus: existing.status,
        toStatus: input.status,
        changedByUserId: actor.id,
        note: input.note || `Status updated to ${input.status}`,
      },
    });

    await createNotification(tx, {
      userId: existing.customer.userId,
      title: 'Booking Status Updated',
      body: `Booking ${existing.bookingNumber} is now ${input.status.replace(/_/g, ' ')}.`,
      data: { bookingId, status: input.status },
    });

    return booking;
  });

  await recordAuditLog({
    userId: actor.id,
    action: 'BOOKING_PROGRESS_UPDATED',
    entityType: 'Booking',
    entityId: bookingId,
    oldValues: { status: existing.status },
    newValues: { status: updated.status },
    ipAddress,
  });

  return updated;
}

async function getBookingHistory(bookingId, actor) {
  const booking = await getAuthorizedBookingOrThrow(bookingId, actor);
  return booking.statusHistory;
}

module.exports = {
  createBooking,
  listBookings,
  getBookingById,
  updateBooking,
  cancelBooking,
  findEligibleWorkers,
  assignWorkerToBooking,
  respondToAssignment,
  updateWorkerProgress,
  getBookingHistory,
};
