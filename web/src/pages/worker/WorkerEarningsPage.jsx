import { useCallback, useEffect, useState } from 'react';
import { IndianRupee, Wallet } from 'lucide-react';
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

export default function WorkerEarningsPage() {
  const [summary, setSummary] = useState(null);
  const [commissions, setCommissions] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, commRes, payRes] = await Promise.all([
        dashboardApi.getWorker({ limit: 5 }),
        financeApi.listCommissionTransactions({ limit: 20 }),
        financeApi.listPayouts({ limit: 20 }),
      ]);
      setSummary(dashRes.data?.earnings || null);
      setCommissions(commRes.data || []);
      setPayouts(payRes.data || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  if (loading && !summary) {
    return <LoadingSpinner label="Loading earnings & payouts..." fullHeight />;
  }

  const commissionCols = [
    { key: 'booking', header: 'Booking #', render: (r) => r.booking?.bookingNumber || '—' },
    { key: 'grossAmount', header: 'Booking Total', render: (r) => `₹${r.grossAmount}` },
    { key: 'workerPercent', header: 'Your Share %', render: (r) => `${r.workerPercent}%` },
    { key: 'workerEarning', header: 'Your Earning', render: (r) => `₹${r.workerEarning}` },
    {
      key: 'payoutStatus',
      header: 'Payout',
      render: (r) => (
        <StatusBadge status={r.workerPayoutId ? 'PAID' : 'PENDING'} label={r.workerPayoutId ? 'Included in Payout' : 'Unpaid'} />
      ),
    },
  ];

  const payoutCols = [
    { key: 'amount', header: 'Amount', render: (r) => `₹${r.amount}` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'referenceNo', header: 'Reference', render: (r) => r.referenceNo || '—' },
    {
      key: 'paidAt',
      header: 'Paid At',
      render: (r) => (r.paidAt ? new Date(r.paidAt).toLocaleString() : '—'),
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (r) => new Date(r.createdAt).toLocaleDateString(),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Earnings & Payouts"
        subtitle="Read-only summary of your job earnings and payout disbursements."
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Earnings"
          value={`₹${summary?.totalEarnings ?? '0.00'}`}
          icon={IndianRupee}
        />
        <StatCard
          title="Pending Payouts"
          value={`₹${summary?.pendingPayouts ?? '0.00'}`}
          icon={Wallet}
        />
        <StatCard
          title="Paid Payouts"
          value={`₹${summary?.paidPayouts ?? '0.00'}`}
          icon={Wallet}
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Job Commission Earnings</h3>
        <DataTable
          columns={commissionCols}
          rows={commissions}
          loading={loading}
          emptyTitle="No earnings yet"
          emptyDescription="Earnings from completed and paid bookings will appear here."
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Payout History</h3>
        <DataTable
          columns={payoutCols}
          rows={payouts}
          loading={loading}
          emptyTitle="No payouts yet"
          emptyDescription="Payout batches processed by your franchise will appear here."
        />
      </div>
    </div>
  );
}
