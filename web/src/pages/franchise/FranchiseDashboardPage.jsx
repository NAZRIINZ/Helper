import { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  IndianRupee,
  RefreshCw,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { extractApiError } from '../../api/client';
import { dashboardApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  DataTable,
  LoadingSpinner,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';

export default function FranchiseDashboardPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError(null);
      try {
        const res = await dashboardApi.getFranchise({ page: targetPage, limit: 8 });
        setData(res.data);
      } catch (err) {
        setError(extractApiError(err));
      } finally {
        setLoading(false);
      }
    },
    [page]
  );

  useEffect(() => {
    loadDashboard(page);
  }, [loadDashboard, page]);

  if (loading && !data) {
    return <LoadingSpinner label="Loading Franchise dashboard..." fullHeight />;
  }

  const workers = data?.workers || {};
  const bookings = data?.bookings || {};
  const finance = data?.finance || {};

  const bookingColumns = [
    { key: 'bookingNumber', header: 'Booking #' },
    { key: 'service', header: 'Service', render: (r) => r.service?.name || '—' },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => r.customer?.user?.fullName || '—',
    },
    {
      key: 'worker',
      header: 'Worker',
      render: (r) => r.assignedWorker?.user?.fullName || 'Unassigned',
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (r) => `₹${r.finalAmount ?? r.quotedAmount ?? '0.00'}`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  const workerPerfColumns = [
    {
      key: 'name',
      header: 'Worker',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.user?.fullName}</p>
          <p className="text-xs text-slate-500">{r.user?.phone}</p>
        </div>
      ),
    },
    { key: 'completedJobs', header: 'Completed Jobs' },
    {
      key: 'ratingAvg',
      header: 'Rating',
      render: (r) => `${r.ratingAvg} (${r.totalRatings})`,
    },
    {
      key: 'verificationStatus',
      header: 'Status',
      render: (r) => <StatusBadge status={r.verificationStatus} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Franchise Territory Dashboard"
        subtitle="Real-time bookings, worker performance, and commission earnings for your territory."
        actions={
          <Button
            variant="secondary"
            icon={RefreshCw}
            onClick={() => loadDashboard(page)}
            disabled={loading}
          >
            Refresh
          </Button>
        }
      />

      {error && (
        <AlertBanner
          variant="error"
          title="Failed to load franchise dashboard"
          message={error.message}
          onClose={() => setError(null)}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Workers"
          value={workers.total ?? 0}
          subtitle={`${workers.active ?? 0} active`}
          icon={Users}
        />
        <StatCard
          title="Total Bookings"
          value={bookings.total ?? 0}
          subtitle={`${bookings.pending ?? 0} pending · ${bookings.assigned ?? 0} assigned`}
          icon={CalendarCheck}
        />
        <StatCard
          title="Completed Jobs"
          value={bookings.completed ?? 0}
          subtitle={`${bookings.cancelled ?? 0} cancelled`}
          icon={CheckCircle2}
        />
        <StatCard
          title="Captured Revenue"
          value={`₹${finance.totalCapturedRevenue ?? '0.00'}`}
          subtitle={`${finance.capturedPaymentsCount ?? 0} captured payments`}
          icon={IndianRupee}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Franchise Commission Earned"
          value={`₹${finance.franchiseCommissionEarned ?? '0.00'}`}
          icon={Wallet}
        />
        <StatCard
          title="Worker Earnings Generated"
          value={`₹${finance.workerEarningsGenerated ?? '0.00'}`}
          icon={Clock}
        />
        <StatCard
          title="Pending Settlements"
          value={`₹${finance.pendingSettlements?.amount ?? '0.00'}`}
          subtitle={`${finance.pendingSettlements?.count ?? 0} pending`}
          icon={XCircle}
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Worker Performance</h3>
        <DataTable
          columns={workerPerfColumns}
          rows={data?.workerPerformance || []}
          loading={loading}
          emptyTitle="No workers yet"
          emptyDescription="Register workers in your territory to see performance metrics."
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Recent Territory Bookings</h3>
        <DataTable
          columns={bookingColumns}
          rows={data?.recentBookings || []}
          loading={loading}
          meta={data?.pagination}
          onPageChange={setPage}
          emptyTitle="No bookings yet"
          emptyDescription="Customer bookings in your territory will appear here."
        />
      </div>
    </div>
  );
}
