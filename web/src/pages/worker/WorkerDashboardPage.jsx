import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  IndianRupee,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { extractApiError } from '../../api/client';
import { dashboardApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  DataTable,
  EmptyState,
  LoadingSpinner,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';

export default function WorkerDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError(null);
      try {
        const res = await dashboardApi.getWorker({ page: targetPage, limit: 8 });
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
    return <LoadingSpinner label="Loading Worker dashboard..." fullHeight />;
  }

  if (data && !data.hasWorkerProfile) {
    return (
      <EmptyState
        title="Worker Profile Pending Onboarding"
        description="Your user account is registered as a Worker, but your local Franchise Hub has not linked your worker profile yet."
      />
    );
  }

  const jobs = data?.jobs || {};
  const earnings = data?.earnings || {};

  const jobColumns = [
    { key: 'bookingNumber', header: 'Booking #' },
    { key: 'service', header: 'Service', render: (r) => r.service?.name || '—' },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => r.customer?.user?.fullName || '—',
    },
    {
      key: 'scheduledStart',
      header: 'Scheduled',
      render: (r) => new Date(r.scheduledStart).toLocaleString(),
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Worker Dashboard"
        subtitle="Track your assigned jobs, pending requests, and earnings."
        actions={
          <>
            <Button variant="primary" onClick={() => navigate('/worker/bookings')}>
              Manage Jobs
            </Button>
            <Button
              variant="secondary"
              icon={RefreshCw}
              onClick={() => loadDashboard(page)}
              disabled={loading}
            >
              Refresh
            </Button>
          </>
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Assigned Jobs"
          value={jobs.totalAssigned ?? 0}
          subtitle={`${jobs.upcoming ?? 0} upcoming`}
          icon={Briefcase}
        />
        <StatCard
          title="Pending Requests"
          value={jobs.pendingAssignments ?? 0}
          subtitle={`${jobs.accepted ?? 0} accepted · ${jobs.inProgress ?? 0} in progress`}
          icon={Clock}
        />
        <StatCard
          title="Completed Jobs"
          value={jobs.completed ?? 0}
          subtitle={`${jobs.cancelled ?? 0} cancelled`}
          icon={CheckCircle2}
        />
        <StatCard
          title="Total Earnings"
          value={`₹${earnings.totalEarnings ?? '0.00'}`}
          subtitle={`Pending payout: ₹${earnings.pendingPayouts ?? '0.00'}`}
          icon={IndianRupee}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          title="Pending Payouts"
          value={`₹${earnings.pendingPayouts ?? '0.00'}`}
          icon={Wallet}
        />
        <StatCard
          title="Paid Payouts"
          value={`₹${earnings.paidPayouts ?? '0.00'}`}
          icon={Wallet}
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Recent Assigned Jobs</h3>
        <DataTable
          columns={jobColumns}
          rows={data?.recentJobs || []}
          loading={loading}
          meta={data?.pagination}
          onPageChange={setPage}
          emptyTitle="No jobs assigned yet"
          emptyDescription="New bookings assigned to you will appear here."
        />
      </div>
    </div>
  );
}
