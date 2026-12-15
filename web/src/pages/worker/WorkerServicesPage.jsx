import { useCallback, useEffect, useState } from 'react';
import { Plus, Power, Trash2 } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { workerApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  LoadingSpinner,
  Modal,
  PageHeader,
  StatusBadge,
} from '../../components/common';

export default function WorkerServicesPage() {
  const [worker, setWorker] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  const [addModal, setAddModal] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmRemove, setConfirmRemove] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, catRes] = await Promise.all([
        workerApi.list({ limit: 1 }),
        workerApi.listServicesCatalog(),
      ]);
      const first = listRes.data?.[0];
      setCatalog(catRes.data || []);
      if (!first) {
        setWorker(null);
        return;
      }
      const detailRes = await workerApi.getById(first.id);
      setWorker(detailRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!worker || !serviceId) return;
    setSaving(true);
    setError(null);
    try {
      await workerApi.assignService(worker.id, {
        serviceId,
        ...(customPrice !== '' ? { customPrice: Number(customPrice) } : {}),
      });
      setAddModal(false);
      setServiceId('');
      setCustomPrice('');
      setSuccess('Service added to your profile.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ws) => {
    if (!worker) return;
    try {
      await workerApi.updateService(worker.id, ws.id, { isActive: !ws.isActive });
      setSuccess('Service status updated.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleConfirmRemove = async () => {
    if (!worker || !confirmRemove) return;
    try {
      await workerApi.removeService(worker.id, confirmRemove.id);
      setConfirmRemove(null);
      setSuccess('Service removed.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading your services..." fullHeight />;
  }

  if (!worker) {
    return (
      <EmptyState
        title="No Worker Profile Found"
        description="Contact your local Franchise Hub to complete your worker onboarding."
      />
    );
  }

  const assignedIds = new Set((worker.workerServices || []).map((ws) => ws.serviceId));
  const unassignedCatalog = catalog.filter((s) => !assignedIds.has(s.id));

  const columns = [
    {
      key: 'service',
      header: 'Service',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.service?.name}</p>
          <p className="text-xs text-slate-500">{r.service?.category?.name}</p>
        </div>
      ),
    },
    {
      key: 'basePrice',
      header: 'Base Price',
      render: (r) => `₹${r.service?.basePrice ?? '0.00'}`,
    },
    {
      key: 'customPrice',
      header: 'Your Price',
      render: (r) => (r.customPrice !== null ? `₹${r.customPrice}` : 'Default'),
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (r) => <StatusBadge status={r.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={Power} onClick={() => handleToggleActive(r)}>
            {r.isActive ? 'Pause' : 'Enable'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Trash2}
            onClick={() => setConfirmRemove(r)}
            className="border-red-200 text-red-600 hover:bg-red-50"
          >
            Remove
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Services"
        subtitle="Manage the services you offer and optional custom pricing."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setAddModal(true)}>
            Add Service
          </Button>
        }
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onClose={() => setSuccess('')} />
      )}

      <DataTable
        columns={columns}
        rows={worker.workerServices || []}
        loading={false}
        emptyTitle="No services assigned"
        emptyDescription="Add services from the catalog to start receiving job requests."
      />

      <Modal isOpen={addModal} onClose={() => setAddModal(false)} title="Add Service">
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Service</label>
            <select
              required
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Service</option>
              {unassignedCatalog.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Base: ₹{s.basePrice})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Custom Price (₹, optional)
            </label>
            <input
              type="number"
              min={1}
              step="0.01"
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
              placeholder="Leave blank to use base price"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || unassignedCatalog.length === 0}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? 'Adding...' : 'Add Service'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
        onConfirm={handleConfirmRemove}
        variant="danger"
        title="Remove Service"
        message={`Remove "${confirmRemove?.service?.name}" from your offered services?`}
      />
    </div>
  );
}
