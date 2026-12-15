import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { financeApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  DataTable,
  Modal,
  PageHeader,
  StatusBadge,
} from '../../components/common';

export default function FranchiseFinancePage() {
  const [tab, setTab] = useState('payments'); // 'payments' | 'commissions' | 'settlements'
  const [payments, setPayments] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [detailSettlement, setDetailSettlement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'payments') {
        const res = await financeApi.listPayments({ limit: 20 });
        setPayments(res.data || []);
      } else if (tab === 'commissions') {
        const res = await financeApi.listCommissionTransactions({ limit: 20 });
        setTransactions(res.data || []);
      } else {
        const res = await financeApi.listSettlements({ limit: 20 });
        setSettlements(res.data || []);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openSettlementDetails = async (id) => {
    try {
      const res = await financeApi.getSettlement(id);
      setDetailSettlement(res.data);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const paymentCols = [
    { key: 'booking', header: 'Booking #', render: (r) => r.booking?.bookingNumber || '—' },
    { key: 'method', header: 'Method' },
    { key: 'grossAmount', header: 'Amount', render: (r) => `₹${r.grossAmount}` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'createdAt',
      header: 'Date',
      render: (r) => new Date(r.createdAt).toLocaleString(),
    },
  ];

  const txCols = [
    { key: 'booking', header: 'Booking #', render: (r) => r.booking?.bookingNumber || '—' },
    { key: 'grossAmount', header: 'Gross', render: (r) => `₹${r.grossAmount}` },
    { key: 'franchiseEarning', header: 'Franchise Share', render: (r) => `₹${r.franchiseEarning}` },
    { key: 'workerEarning', header: 'Worker Share', render: (r) => `₹${r.workerEarning}` },
    {
      key: 'createdAt',
      header: 'Date',
      render: (r) => new Date(r.createdAt).toLocaleString(),
    },
  ];

  const settlementCols = [
    {
      key: 'period',
      header: 'Period',
      render: (r) =>
        `${new Date(r.periodStart).toLocaleDateString()} – ${new Date(r.periodEnd).toLocaleDateString()}`,
    },
    { key: 'totalGross', header: 'Total Gross', render: (r) => `₹${r.totalGross}` },
    { key: 'totalEarned', header: 'Franchise Earned', render: (r) => `₹${r.totalEarned}` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Details',
      render: (r) => (
        <Button variant="secondary" size="sm" icon={Eye} onClick={() => openSettlementDetails(r.id)}>
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Franchise Finance & Settlements"
        subtitle="View payments, commission splits, and settlement history for your franchise."
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}

      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200">
        {[
          { key: 'payments', label: 'Payments' },
          { key: 'commissions', label: 'Commission Transactions' },
          { key: 'settlements', label: 'Settlements' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors duration-150 ${
              tab === t.key
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'payments' && (
        <DataTable
          columns={paymentCols}
          rows={payments}
          loading={loading}
          emptyTitle="No payments yet"
          emptyDescription="Captured and pending booking payments in your territory will appear here."
        />
      )}

      {tab === 'commissions' && (
        <DataTable
          columns={txCols}
          rows={transactions}
          loading={loading}
          emptyTitle="No commission transactions yet"
          emptyDescription="Calculated commissions for completed bookings will appear here."
        />
      )}

      {tab === 'settlements' && (
        <DataTable
          columns={settlementCols}
          rows={settlements}
          loading={loading}
          emptyTitle="No settlements yet"
          emptyDescription="Franchise settlement batches generated by Super Admin will appear here."
        />
      )}

      <Modal
        isOpen={Boolean(detailSettlement)}
        onClose={() => setDetailSettlement(null)}
        title="Settlement Details"
        maxWidth="max-w-xl"
      >
        {detailSettlement && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Total Earned</p>
                <p className="font-bold text-slate-900">₹{detailSettlement.totalEarned}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <StatusBadge status={detailSettlement.status} />
              </div>
              {detailSettlement.referenceNo && (
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500">Reference Number</p>
                  <p className="font-mono text-xs">{detailSettlement.referenceNo}</p>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Included Bookings</h4>
              <div className="space-y-1.5">
                {(detailSettlement.commissions || []).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span>{c.booking?.bookingNumber}</span>
                    <span className="font-semibold">₹{c.franchiseEarning}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
