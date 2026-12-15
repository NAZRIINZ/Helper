import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { financeApi, franchiseApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  DataTable,
  Modal,
  PageHeader,
  StatusBadge,
} from '../../components/common';

export default function AdminFinancePage() {
  const [tab, setTab] = useState('payments'); // 'payments' | 'commissions' | 'settlements' | 'payouts'
  const [payments, setPayments] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [franchises, setFranchises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  // Create Commission Config Modal
  const [cfgModal, setCfgModal] = useState(false);
  const [cfgForm, setCfgForm] = useState({
    name: '',
    workerPercent: 75,
    franchisePercent: 15,
    platformPercent: 10,
    isDefault: false,
  });

  // Create Settlement Modal
  const [settleModal, setSettleModal] = useState(false);
  const [settleForm, setSettleForm] = useState({
    franchiseId: '',
    periodStart: '',
    periodEnd: '',
  });

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'payments') {
        const res = await financeApi.listPayments({ limit: 20 });
        setPayments(res.data || []);
      } else if (tab === 'commissions') {
        const [cRes, tRes] = await Promise.all([
          financeApi.listCommissionConfigs(),
          financeApi.listCommissionTransactions({ limit: 20 }),
        ]);
        setConfigs(cRes.data || []);
        setTransactions(tRes.data || []);
      } else if (tab === 'settlements') {
        const [sRes, fRes] = await Promise.all([
          financeApi.listSettlements({ limit: 20 }),
          franchiseApi.list({ limit: 50 }),
        ]);
        setSettlements(sRes.data || []);
        setFranchises(fRes.data || []);
      } else if (tab === 'payouts') {
        const pRes = await financeApi.listPayouts({ limit: 20 });
        setPayouts(pRes.data || []);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const handleCreateConfig = async (e) => {
    e.preventDefault();
    try {
      await financeApi.createCommissionConfig({
        ...cfgForm,
        workerPercent: Number(cfgForm.workerPercent),
        franchisePercent: Number(cfgForm.franchisePercent),
        platformPercent: Number(cfgForm.platformPercent),
      });
      setCfgModal(false);
      setSuccess('Commission configuration created.');
      loadTab();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleCreateSettlement = async (e) => {
    e.preventDefault();
    try {
      await financeApi.createSettlement({
        franchiseId: settleForm.franchiseId,
        periodStart: new Date(settleForm.periodStart).toISOString(),
        periodEnd: new Date(settleForm.periodEnd).toISOString(),
      });
      setSettleModal(false);
      setSuccess('Franchise settlement created.');
      loadTab();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSettlementStatus = async (id, status) => {
    try {
      await financeApi.updateSettlementStatus(id, { status });
      setSuccess(`Settlement marked ${status}.`);
      loadTab();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handlePayoutStatus = async (id, status) => {
    try {
      await financeApi.updatePayoutStatus(id, { status });
      setSuccess(`Payout marked ${status}.`);
      loadTab();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const paymentCols = [
    {
      key: 'booking',
      header: 'Booking #',
      render: (r) => r.booking?.bookingNumber || '—',
    },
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
    { key: 'workerEarning', header: 'Worker', render: (r) => `₹${r.workerEarning}` },
    { key: 'franchiseEarning', header: 'Franchise', render: (r) => `₹${r.franchiseEarning}` },
    { key: 'platformEarning', header: 'Platform', render: (r) => `₹${r.platformEarning}` },
  ];

  const settlementCols = [
    { key: 'franchise', header: 'Franchise', render: (r) => r.franchise?.businessName || '—' },
    { key: 'totalGross', header: 'Gross', render: (r) => `₹${r.totalGross}` },
    { key: 'totalEarned', header: 'Franchise Earned', render: (r) => `₹${r.totalEarned}` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {r.status === 'PENDING' && (
            <Button variant="secondary" size="sm" onClick={() => handleSettlementStatus(r.id, 'APPROVED')}>
              Approve
            </Button>
          )}
          {r.status === 'APPROVED' && (
            <Button variant="success" size="sm" onClick={() => handleSettlementStatus(r.id, 'SETTLED')}>
              Mark Settled
            </Button>
          )}
        </div>
      ),
    },
  ];

  const payoutCols = [
    { key: 'worker', header: 'Worker', render: (r) => r.worker?.user?.fullName || '—' },
    { key: 'amount', header: 'Amount', render: (r) => `₹${r.amount}` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        r.status === 'PENDING' || r.status === 'PROCESSING' ? (
          <Button variant="success" size="sm" onClick={() => handlePayoutStatus(r.id, 'PAID')}>
            Mark Paid
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance & Commission Management"
        subtitle="Track payments, configure commission splits, settle franchises, and manage worker payouts."
        actions={
          tab === 'commissions' ? (
            <Button variant="primary" icon={Plus} onClick={() => setCfgModal(true)}>
              New Commission Rule
            </Button>
          ) : tab === 'settlements' ? (
            <Button variant="primary" icon={Plus} onClick={() => setSettleModal(true)}>
              Generate Settlement
            </Button>
          ) : null
        }
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onClose={() => setSuccess('')} />
      )}

      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200">
        {[
          { key: 'payments', label: 'Payments' },
          { key: 'commissions', label: 'Commissions' },
          { key: 'settlements', label: 'Franchise Settlements' },
          { key: 'payouts', label: 'Worker Payouts' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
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
        <DataTable columns={paymentCols} rows={payments} loading={loading} />
      )}

      {tab === 'commissions' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {configs.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-900">{c.name}</p>
                  {c.isDefault && <StatusBadge status="ACTIVE" label="Default" />}
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  Worker {c.workerPercent}% · Franchise {c.franchisePercent}% · Platform{' '}
                  {c.platformPercent}%
                </p>
              </div>
            ))}
          </div>
          <DataTable columns={txCols} rows={transactions} loading={loading} />
        </div>
      )}

      {tab === 'settlements' && (
        <DataTable columns={settlementCols} rows={settlements} loading={loading} />
      )}

      {tab === 'payouts' && (
        <DataTable columns={payoutCols} rows={payouts} loading={loading} />
      )}

      <Modal isOpen={cfgModal} onClose={() => setCfgModal(false)} title="New Commission Rule">
        <form onSubmit={handleCreateConfig} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Rule Name"
            value={cfgForm.name}
            onChange={(e) => setCfgForm({ ...cfgForm, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-600">Worker %</label>
              <input
                type="number"
                step="0.01"
                required
                value={cfgForm.workerPercent}
                onChange={(e) => setCfgForm({ ...cfgForm, workerPercent: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">Franchise %</label>
              <input
                type="number"
                step="0.01"
                required
                value={cfgForm.franchisePercent}
                onChange={(e) => setCfgForm({ ...cfgForm, franchisePercent: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">Platform %</label>
              <input
                type="number"
                step="0.01"
                required
                value={cfgForm.platformPercent}
                onChange={(e) => setCfgForm({ ...cfgForm, platformPercent: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={cfgForm.isDefault}
              onChange={(e) => setCfgForm({ ...cfgForm, isDefault: e.target.checked })}
            />
            Set as Default Rule
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCfgModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Save Rule
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={settleModal}
        onClose={() => setSettleModal(false)}
        title="Generate Franchise Settlement"
      >
        <form onSubmit={handleCreateSettlement} className="space-y-4">
          <select
            required
            value={settleForm.franchiseId}
            onChange={(e) => setSettleForm({ ...settleForm, franchiseId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select Franchise</option>
            {franchises.map((f) => (
              <option key={f.id} value={f.id}>
                {f.franchiseCode} — {f.businessName}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-600">Period Start</label>
              <input
                type="datetime-local"
                required
                value={settleForm.periodStart}
                onChange={(e) => setSettleForm({ ...settleForm, periodStart: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">Period End</label>
              <input
                type="datetime-local"
                required
                value={settleForm.periodEnd}
                onChange={(e) => setSettleForm({ ...settleForm, periodEnd: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSettleModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Generate
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
