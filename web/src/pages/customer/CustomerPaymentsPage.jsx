import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { dashboardApi, financeApi } from '../../api/services';
import {
  AlertBanner,
  DataTable,
  LoadingSpinner,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';

export default function CustomerPaymentsPage() {
  const [summary, setSummary] = useState(null);
  const [payments, setPayments] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, payRes] = await Promise.all([
        dashboardApi.getCustomer({ limit: 5 }),
        financeApi.listPayments({ page, limit: 10 }),
      ]);
      setSummary(dashRes.data?.payments || null);
      setPayments(payRes.data || []);
      setMeta(payRes.meta || null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  if (loading && !summary) {
    return <LoadingSpinner label="Loading payment history..." fullHeight />;
  }

  const columns = [
    {
      key: 'booking',
      header: 'Booking #',
      render: (r) => (
        <Link
          to={`/customer/bookings/${r.bookingId}`}
          className="font-semibold text-brand-600 hover:underline"
        >
          {r.booking?.bookingNumber || '—'}
        </Link>
      ),
    },
    { key: 'method', header: 'Method' },
    { key: 'grossAmount', header: 'Amount', render: (r) => `₹${r.grossAmount}` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'ref',
      header: 'Reference',
      render: (r) => {
        const ref = r.gatewayPaymentId || r.gatewayOrderId;
        const isDemo = ref && ref.startsWith('DEMO-');
        return (
          <div className="flex items-center gap-1.5">
            {isDemo && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                DEMO
              </span>
            )}
            <span className="font-mono text-xs text-slate-600">
              {ref || 'Cash / Local Hub'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'createdAt',
      header: 'Date',
      render: (r) => new Date(r.paidAt || r.createdAt).toLocaleString(),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment History"
        subtitle="View payment records for your completed service bookings."
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}

      <AlertBanner
        variant="info"
        title="Demo Payment Mode Active"
        message="Online payments (UPI Demo & Card Demo) are simulated for testing. Transactions marked DEMO do not involve real bank or Razorpay charges."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          title="Total Captured Payments"
          value={`₹${summary?.totalCapturedAmount ?? '0.00'}`}
          subtitle={`${summary?.capturedCount ?? 0} completed payments`}
          icon={CreditCard}
        />
      </div>

      <DataTable
        columns={columns}
        rows={payments}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No payment records yet"
        emptyDescription="Payments recorded for your bookings will appear here."
      />
    </div>
  );
}
