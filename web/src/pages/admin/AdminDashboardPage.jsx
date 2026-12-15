import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarCheck,
  IndianRupee,
  MapPin,
  RefreshCw,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { extractApiError } from '../../api/client';
import { dashboardApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  DataTable,
  LoadingSpinner,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';

export default function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const res = await dashboardApi.getSuperAdmin({ page: targetPage, limit: 8 });
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadDashboard(page);
  }, [loadDashboard, page]);

  if (loading && !data) {
    return <LoadingSpinner label="Loading Super Admin analytics..." fullHeight />;
  }

  const overview = data?.overview || {};
  const bookings = data?.bookings || {};
  const finance = data?.finance || {};
  const statusEntries = Object.entries(bookings.byStatus || {});

  const bookingColumns = [
    { key: 'bookingNumber', header: 'Booking #' },
    {
      key: 'service',
      header: 'Service',
      render: (row) => row.service?.name || '—',
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (row) => row.customer?.user?.fullName || '—',
    },
    {
      key: 'franchise',
      header: 'Franchise',
      render: (row) => row.franchise?.businessName || '—',
    },
    {
      key: 'quotedAmount',
      header: 'Amount',
      render: (row) => `₹${row.finalAmount ?? row.quotedAmount ?? '0.00'}`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const activityColumns = [
    { key: 'action', header: 'Action' },
    { key: 'entityType', header: 'Entity' },
    {
      key: 'user',
      header: 'Actor',
      render: (row) => row.user?.fullName || 'System',
    },
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (row) => new Date(row.createdAt).toLocaleString(),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kerala Platform Overview"
        subtitle="Live platform metrics from PostgreSQL across all districts, franchises, and bookings."
        actions={
          <Button
            variant="secondary"
            onClick={() => loadDashboard(page)}
            disabled={loading}
            icon={RefreshCw}
          >
            Refresh
          </Button>
        }
      />

      {error && (
        <AlertBanner
          variant="error"
          title="Failed to load dashboard"
          message={error.message}
          onClose={() => setError(null)}
        />
      )}

      {/* Primary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Customers"
          value={overview.totalCustomers ?? 0}
          icon={Users}
        />
        <StatCard
          title="Total Workers"
          value={overview.totalWorkers ?? 0}
          subtitle={`${overview.activeWorkers ?? 0} active · ${overview.inactiveWorkers ?? 0} inactive`}
          icon={Wrench}
        />
        <StatCard
          title="Franchises & Territories"
          value={`${overview.totalFranchises ?? 0} / ${overview.totalTerritories ?? 0}`}
          subtitle={`${overview.totalActiveServices ?? 0} active services`}
          icon={Building2}
        />
        <StatCard
          title="Total Bookings"
          value={bookings.total ?? 0}
          subtitle={`${finance.capturedPaymentsCount ?? 0} captured payments`}
          icon={CalendarCheck}
        />
      </div>

      {/* Financial KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Captured Payments"
          value={`₹${finance.totalCapturedPaymentAmount ?? '0.00'}`}
          icon={IndianRupee}
        />
        <StatCard
          title="Platform Commission"
          value={`₹${finance.platformCommission ?? '0.00'}`}
          subtitle={`Franchise: ₹${finance.franchiseCommission ?? '0.00'} · Worker: ₹${finance.workerCommission ?? '0.00'}`}
          icon={Wallet}
        />
        <StatCard
          title="Pending Settlements"
          value={`₹${finance.pendingFranchiseSettlements?.amount ?? '0.00'}`}
          subtitle={`${finance.pendingFranchiseSettlements?.count ?? 0} pending settlements`}
          icon={MapPin}
        />
        <StatCard
          title="Pending Worker Payouts"
          value={`₹${finance.pendingWorkerPayouts?.amount ?? '0.00'}`}
          subtitle={`${finance.pendingWorkerPayouts?.count ?? 0} pending payouts`}
          icon={Wallet}
        />
      </div>

      {/* Bookings Grouped by Status */}
      <Card title="Bookings by Status">
        {statusEntries.length === 0 ? (
          <p className="text-xs text-slate-500">No bookings recorded yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {statusEntries.map(([status, count]) => (
              <div
                key={status}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <StatusBadge status={status} />
                <span className="text-sm font-bold text-slate-900">{count}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Recent Bookings */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Recent Bookings</h3>
        <DataTable
          columns={bookingColumns}
          rows={data?.recentBookings || []}
          loading={loading}
          emptyTitle="No bookings yet"
          emptyDescription="Bookings created by customers will appear here."
          meta={data?.pagination}
          onPageChange={setPage}
        />
      </div>

      {/* Recent Audit Activities */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Recent Audit Activities</h3>
        <DataTable
          columns={activityColumns}
          rows={data?.recentActivities || []}
          loading={loading}
          emptyTitle="No recent activity"
          emptyDescription="Audit log entries will appear here."
        />
      </div>
    </div>
  );
}
