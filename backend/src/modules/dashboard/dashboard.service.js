const {
  BookingStatus,
  PaymentStatus,
  PayoutStatus,
  Prisma,
  SettlementStatus,
} = require('@prisma/client');
const { prisma } = require('../../config/database');
const { ForbiddenError } = require('../../utils/errors');
const { buildPaginationMeta, parsePagination } = require('../../utils/response');

const Decimal = Prisma.Decimal;

function toMoney(val) {
  return new Decimal(val ?? 0).toFixed(2);
}

function buildDateRangeFilter(query, field = 'createdAt') {
  if (!query.fromDate && !query.toDate) return {};
  const range = {};
  if (query.fromDate) range.gte = new Date(String(query.fromDate));
  if (query.toDate) range.lte = new Date(String(query.toDate));
  return { [field]: range };
}

function formatStatusCounts(grouped) {
  const map = {};
  for (const row of grouped) {
    map[row.status] = row._count._all;
  }
  return map;
}

// -----------------------------------------------------------------------------
// 1. SUPER ADMIN DASHBOARD
// -----------------------------------------------------------------------------

async function getSuperAdminDashboard(query) {
  const { page, limit, skip } = parsePagination(query);
  const dateFilter = buildDateRangeFilter(query, 'createdAt');

  const [
    totalCustomers,
    totalWorkers,
    activeWorkers,
    inactiveWorkers,
    totalFranchises,
    totalTerritories,
    totalActiveServices,
    totalBookings,
    bookingsGrouped,
    capturedPaymentsAgg,
    commissionAgg,
    pendingSettlementsAgg,
    pendingPayoutsAgg,
    recentBookings,
    recentActivities,
  ] = await Promise.all([
    prisma.customer.count(),
    prisma.worker.count(),
    prisma.worker.count({ where: { user: { isActive: true } } }),
    prisma.worker.count({ where: { user: { isActive: false } } }),
    prisma.franchise.count(),
    prisma.territory.count(),
    prisma.service.count({ where: { isActive: true } }),
    prisma.booking.count({ where: dateFilter }),
    prisma.booking.groupBy({
      by: ['status'],
      where: dateFilter,
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: { status: PaymentStatus.CAPTURED, ...dateFilter },
      _sum: { grossAmount: true },
      _count: { _all: true },
    }),
    prisma.commissionTransaction.aggregate({
      where: dateFilter,
      _sum: {
        platformEarning: true,
        franchiseEarning: true,
        workerEarning: true,
      },
    }),
    prisma.franchiseSettlement.aggregate({
      where: { status: { in: [SettlementStatus.PENDING, SettlementStatus.APPROVED] } },
      _sum: { totalEarned: true },
      _count: { _all: true },
    }),
    prisma.workerPayout.aggregate({
      where: { status: { in: [PayoutStatus.PENDING, PayoutStatus.PROCESSING] } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.booking.findMany({
      where: dateFilter,
      include: {
        service: { select: { id: true, name: true } },
        franchise: { select: { id: true, franchiseCode: true, businessName: true } },
        customer: { include: { user: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.findMany({
      where: dateFilter,
      include: {
        user: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  return {
    overview: {
      totalCustomers,
      totalWorkers,
      activeWorkers,
      inactiveWorkers,
      totalFranchises,
      totalTerritories,
      totalActiveServices,
    },
    bookings: {
      total: totalBookings,
      byStatus: formatStatusCounts(bookingsGrouped),
    },
    finance: {
      capturedPaymentsCount: capturedPaymentsAgg._count._all,
      totalCapturedPaymentAmount: toMoney(capturedPaymentsAgg._sum.grossAmount),
      platformCommission: toMoney(commissionAgg._sum.platformEarning),
      franchiseCommission: toMoney(commissionAgg._sum.franchiseEarning),
      workerCommission: toMoney(commissionAgg._sum.workerEarning),
      pendingFranchiseSettlements: {
        count: pendingSettlementsAgg._count._all,
        amount: toMoney(pendingSettlementsAgg._sum.totalEarned),
      },
      pendingWorkerPayouts: {
        count: pendingPayoutsAgg._count._all,
        amount: toMoney(pendingPayoutsAgg._sum.amount),
      },
    },
    recentBookings,
    recentActivities,
    pagination: buildPaginationMeta(page, limit, totalBookings),
  };
}

// -----------------------------------------------------------------------------
// 2. FRANCHISE DASHBOARD
// -----------------------------------------------------------------------------

async function getFranchiseDashboard(query, actor) {
  if (!actor.franchiseId) {
    throw new ForbiddenError('Account is not linked to an active franchise');
  }
  const franchiseId = actor.franchiseId;
  const { page, limit, skip } = parsePagination(query);
  const dateFilter = buildDateRangeFilter(query, 'createdAt');

  const [
    totalWorkers,
    activeWorkers,
    totalBookings,
    bookingsGrouped,
    capturedPaymentsAgg,
    commissionAgg,
    pendingSettlementsAgg,
    workerPerformance,
    recentBookings,
  ] = await Promise.all([
    prisma.worker.count({ where: { franchiseId } }),
    prisma.worker.count({ where: { franchiseId, user: { isActive: true } } }),
    prisma.booking.count({ where: { franchiseId, ...dateFilter } }),
    prisma.booking.groupBy({
      by: ['status'],
      where: { franchiseId, ...dateFilter },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: {
        status: PaymentStatus.CAPTURED,
        booking: { franchiseId },
        ...dateFilter,
      },
      _sum: { grossAmount: true },
      _count: { _all: true },
    }),
    prisma.commissionTransaction.aggregate({
      where: { franchiseId, ...dateFilter },
      _sum: {
        grossAmount: true,
        franchiseEarning: true,
        workerEarning: true,
        platformEarning: true,
      },
    }),
    prisma.franchiseSettlement.aggregate({
      where: {
        franchiseId,
        status: { in: [SettlementStatus.PENDING, SettlementStatus.APPROVED] },
      },
      _sum: { totalEarned: true },
      _count: { _all: true },
    }),
    prisma.worker.findMany({
      where: { franchiseId },
      select: {
        id: true,
        completedJobs: true,
        ratingAvg: true,
        totalRatings: true,
        verificationStatus: true,
        user: { select: { fullName: true, phone: true, isActive: true } },
      },
      orderBy: [{ completedJobs: 'desc' }, { ratingAvg: 'desc' }],
      take: 10,
    }),
    prisma.booking.findMany({
      where: { franchiseId, ...dateFilter },
      include: {
        service: { select: { id: true, name: true } },
        customer: { include: { user: { select: { fullName: true, phone: true } } } },
        assignedWorker: {
          include: { user: { select: { fullName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  const byStatus = formatStatusCounts(bookingsGrouped);

  return {
    franchiseId,
    territoryId: actor.territoryId,
    workers: {
      total: totalWorkers,
      active: activeWorkers,
    },
    bookings: {
      total: totalBookings,
      pending: byStatus[BookingStatus.PENDING] || 0,
      assigned: byStatus[BookingStatus.ASSIGNED] || 0,
      completed:
        (byStatus[BookingStatus.COMPLETED] || 0) +
        (byStatus[BookingStatus.PAYMENT_PENDING] || 0) +
        (byStatus[BookingStatus.PAYMENT_COMPLETED] || 0),
      cancelled: byStatus[BookingStatus.CANCELLED] || 0,
      byStatus,
    },
    finance: {
      capturedPaymentsCount: capturedPaymentsAgg._count._all,
      totalCapturedRevenue: toMoney(capturedPaymentsAgg._sum.grossAmount),
      franchiseCommissionEarned: toMoney(commissionAgg._sum.franchiseEarning),
      workerEarningsGenerated: toMoney(commissionAgg._sum.workerEarning),
      platformCommission: toMoney(commissionAgg._sum.platformEarning),
      pendingSettlements: {
        count: pendingSettlementsAgg._count._all,
        amount: toMoney(pendingSettlementsAgg._sum.totalEarned),
      },
    },
    workerPerformance,
    recentBookings,
    pagination: buildPaginationMeta(page, limit, totalBookings),
  };
}

// -----------------------------------------------------------------------------
// 3. WORKER DASHBOARD
// -----------------------------------------------------------------------------

async function getWorkerDashboard(query, actor) {
  const worker = await prisma.worker.findUnique({
    where: { userId: actor.id },
  });

  if (!worker) {
    return {
      hasWorkerProfile: false,
      jobs: {
        totalAssigned: 0,
        pendingAssignments: 0,
        accepted: 0,
        inProgress: 0,
        completed: 0,
        upcoming: 0,
        cancelled: 0,
      },
      earnings: {
        totalEarnings: '0.00',
        pendingPayouts: '0.00',
        paidPayouts: '0.00',
      },
      recentJobs: [],
      pagination: buildPaginationMeta(1, 20, 0),
    };
  }

  const { page, limit, skip } = parsePagination(query);
  const dateFilter = buildDateRangeFilter(query, 'createdAt');
  const now = new Date();

  const [
    totalAssigned,
    pendingAssignments,
    jobsGrouped,
    upcomingCount,
    earningsAgg,
    pendingPayoutsAgg,
    paidPayoutsAgg,
    recentJobs,
  ] = await Promise.all([
    prisma.booking.count({ where: { assignedWorkerId: worker.id, ...dateFilter } }),
    prisma.bookingAssignment.count({
      where: { workerId: worker.id, status: 'OFFERED' },
    }),
    prisma.booking.groupBy({
      by: ['status'],
      where: { assignedWorkerId: worker.id, ...dateFilter },
      _count: { _all: true },
    }),
    prisma.booking.count({
      where: {
        assignedWorkerId: worker.id,
        scheduledStart: { gte: now },
        status: {
          in: [
            BookingStatus.ASSIGNED,
            BookingStatus.ACCEPTED,
            BookingStatus.ON_THE_WAY,
            BookingStatus.IN_PROGRESS,
          ],
        },
      },
    }),
    prisma.commissionTransaction.aggregate({
      where: { workerId: worker.id, ...dateFilter },
      _sum: { workerEarning: true },
    }),
    prisma.workerPayout.aggregate({
      where: {
        workerId: worker.id,
        status: { in: [PayoutStatus.PENDING, PayoutStatus.PROCESSING] },
      },
      _sum: { amount: true },
    }),
    prisma.workerPayout.aggregate({
      where: { workerId: worker.id, status: PayoutStatus.PAID },
      _sum: { amount: true },
    }),
    prisma.booking.findMany({
      where: { assignedWorkerId: worker.id, ...dateFilter },
      include: {
        service: { select: { id: true, name: true, nameMl: true } },
        customer: { include: { user: { select: { fullName: true, phone: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  const byStatus = formatStatusCounts(jobsGrouped);

  return {
    hasWorkerProfile: true,
    workerId: worker.id,
    jobs: {
      totalAssigned,
      pendingAssignments,
      accepted: byStatus[BookingStatus.ACCEPTED] || 0,
      inProgress:
        (byStatus[BookingStatus.ON_THE_WAY] || 0) +
        (byStatus[BookingStatus.IN_PROGRESS] || 0),
      completed:
        (byStatus[BookingStatus.COMPLETED] || 0) +
        (byStatus[BookingStatus.PAYMENT_PENDING] || 0) +
        (byStatus[BookingStatus.PAYMENT_COMPLETED] || 0),
      upcoming: upcomingCount,
      cancelled: byStatus[BookingStatus.CANCELLED] || 0,
    },
    earnings: {
      totalEarnings: toMoney(earningsAgg._sum.workerEarning),
      pendingPayouts: toMoney(pendingPayoutsAgg._sum.amount),
      paidPayouts: toMoney(paidPayoutsAgg._sum.amount),
    },
    recentJobs,
    pagination: buildPaginationMeta(page, limit, totalAssigned),
  };
}

// -----------------------------------------------------------------------------
// 4. CUSTOMER DASHBOARD
// -----------------------------------------------------------------------------

async function getCustomerDashboard(query, actor) {
  const customer = await prisma.customer.findUnique({
    where: { userId: actor.id },
  });

  if (!customer) {
    return {
      hasCustomerProfile: false,
      bookings: {
        total: 0,
        active: 0,
        upcoming: 0,
        completed: 0,
        cancelled: 0,
      },
      payments: {
        totalCapturedAmount: '0.00',
        recentPayments: [],
      },
      upcomingServices: [],
      recentBookings: [],
      pagination: buildPaginationMeta(1, 20, 0),
    };
  }

  const { page, limit, skip } = parsePagination(query);
  const dateFilter = buildDateRangeFilter(query, 'createdAt');
  const now = new Date();

  const [
    totalBookings,
    bookingsGrouped,
    upcomingCount,
    capturedPaymentsAgg,
    recentPayments,
    upcomingServices,
    recentBookings,
  ] = await Promise.all([
    prisma.booking.count({ where: { customerId: customer.id, ...dateFilter } }),
    prisma.booking.groupBy({
      by: ['status'],
      where: { customerId: customer.id, ...dateFilter },
      _count: { _all: true },
    }),
    prisma.booking.count({
      where: {
        customerId: customer.id,
        scheduledStart: { gte: now },
        status: {
          in: [
            BookingStatus.PENDING,
            BookingStatus.ASSIGNED,
            BookingStatus.ACCEPTED,
            BookingStatus.ON_THE_WAY,
            BookingStatus.IN_PROGRESS,
          ],
        },
      },
    }),
    prisma.payment.aggregate({
      where: {
        status: PaymentStatus.CAPTURED,
        booking: { customerId: customer.id },
        ...dateFilter,
      },
      _sum: { grossAmount: true },
      _count: { _all: true },
    }),
    prisma.payment.findMany({
      where: { booking: { customerId: customer.id } },
      include: {
        booking: { select: { id: true, bookingNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.booking.findMany({
      where: {
        customerId: customer.id,
        scheduledStart: { gte: now },
        status: {
          in: [
            BookingStatus.PENDING,
            BookingStatus.ASSIGNED,
            BookingStatus.ACCEPTED,
            BookingStatus.ON_THE_WAY,
            BookingStatus.IN_PROGRESS,
          ],
        },
      },
      include: {
        service: { select: { id: true, name: true, nameMl: true } },
        assignedWorker: {
          include: { user: { select: { fullName: true, phone: true } } },
        },
      },
      orderBy: { scheduledStart: 'asc' },
      take: 5,
    }),
    prisma.booking.findMany({
      where: { customerId: customer.id, ...dateFilter },
      include: {
        service: { select: { id: true, name: true, nameMl: true } },
        assignedWorker: {
          include: { user: { select: { fullName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  const byStatus = formatStatusCounts(bookingsGrouped);

  return {
    hasCustomerProfile: true,
    customerId: customer.id,
    bookings: {
      total: totalBookings,
      active:
        (byStatus[BookingStatus.PENDING] || 0) +
        (byStatus[BookingStatus.ASSIGNED] || 0) +
        (byStatus[BookingStatus.ACCEPTED] || 0) +
        (byStatus[BookingStatus.ON_THE_WAY] || 0) +
        (byStatus[BookingStatus.IN_PROGRESS] || 0),
      upcoming: upcomingCount,
      completed:
        (byStatus[BookingStatus.COMPLETED] || 0) +
        (byStatus[BookingStatus.PAYMENT_PENDING] || 0) +
        (byStatus[BookingStatus.PAYMENT_COMPLETED] || 0),
      cancelled: byStatus[BookingStatus.CANCELLED] || 0,
    },
    payments: {
      capturedCount: capturedPaymentsAgg._count._all,
      totalCapturedAmount: toMoney(capturedPaymentsAgg._sum.grossAmount),
      recentPayments,
    },
    upcomingServices,
    recentBookings,
    pagination: buildPaginationMeta(page, limit, totalBookings),
  };
}

module.exports = {
  getSuperAdminDashboard,
  getFranchiseDashboard,
  getWorkerDashboard,
  getCustomerDashboard,
};
