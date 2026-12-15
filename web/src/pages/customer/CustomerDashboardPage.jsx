import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Plus,
  RefreshCw,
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

export default function CustomerDashboardPage() {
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
        const res = await dashboardApi.getCustomer({ page: targetPage, limit: 8 });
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
    return <LoadingSpinner label="Loading your dashboard..." fullHeight />;
  }

  const bookings = data?.bookings || {};
  const payments = data?.payments || {};

  const bookingColumns = [
    {
      key: 'bookingNumber',
      header: 'Booking #',
      render: (r) => (
        <Link
          to={`/customer/bookings/${r.id}`}
          className="font-semibold text-brand-600 hover:underline"
        >
          {r.bookingNumber}
        </Link>
      ),
    },
    { key: 'service', header: 'Service', render: (r) => r.service?.name || '—' },
    {
      key: 'worker',
      header: 'Worker',
      render: (r) => r.assignedWorker?.user?.fullName || 'Pending Assignment',
    },
    {
      key: 'scheduledStart',
      header: 'Scheduled',
      render: (r) => new Date(r.scheduledStart).toLocaleString(),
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
        title="Customer Dashboard"
        subtitle="Book verified local helpers in your Panchayat and track your service requests."
        actions={
          <>
            <Button variant="primary" icon={Plus} onClick={() => navigate('/customer/bookings/new')}>
              New Booking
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
          title="Total Bookings"
          value={bookings.total ?? 0}
          subtitle={`${bookings.upcoming ?? 0} upcoming`}
          icon={ClipboardList}
        />
        <StatCard
          title="Active Bookings"
          value={bookings.active ?? 0}
          icon={Clock}
        />
        <StatCard
          title="Completed"
          value={bookings.completed ?? 0}
          subtitle={`${bookings.cancelled ?? 0} cancelled`}
          icon={CheckCircle2}
        />
        <StatCard
          title="Total Paid"
          value={`₹${payments.totalCapturedAmount ?? '0.00'}`}
          subtitle={`${payments.capturedCount ?? 0} captured payments`}
          icon={CreditCard}
        />
      </div>

      {(data?.upcomingServices || []).length > 0 && (
        <Card
          title={
            <span className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-brand-600" />
              Upcoming Services
            </span>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {data.upcomingServices.map((b) => (
              <Link
                key={b.id}
                to={`/customer/bookings/${b.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 transition-colors duration-150 hover:bg-slate-50"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{b.service?.name}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(b.scheduledStart).toLocaleString()}
                  </p>
                </div>
                <StatusBadge status={b.status} />
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Recent Bookings</h3>
        <DataTable
          columns={bookingColumns}
          rows={data?.recentBookings || []}
          loading={loading}
          meta={data?.pagination}
          onPageChange={setPage}
          emptyTitle="No bookings yet"
          emptyDescription="Browse services and create your first booking."
        />
      </div>
    </div>
  );
}
