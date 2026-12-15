import { useCallback, useEffect, useState } from 'react';
import { Eye, Plus, Power, Search } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { territoryApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/common';

export default function AdminTerritoriesPage() {
  const [districts, setDistricts] = useState([]);
  const [localBodies, setLocalBodies] = useState([]);
  const [territories, setTerritories] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  // Create Local Body Modal
  const [lbModalOpen, setLbModalOpen] = useState(false);
  const [lbForm, setLbForm] = useState({
    districtId: '',
    type: 'GRAMA_PANCHAYAT',
    code: '',
    name: '',
    totalWards: 10,
    pinCode: '',
  });
  const [savingLb, setSavingLb] = useState(false);

  // Create Territory Modal
  const [tModalOpen, setTModalOpen] = useState(false);
  const [tForm, setTForm] = useState({
    code: '',
    name: '',
    localBodyId: '',
    wardRange: '',
    wardIds: [],
  });
  const [availableWards, setAvailableWards] = useState([]);
  const [savingT, setSavingT] = useState(false);

  // View Territory Details / Wards Modal
  const [viewTerritory, setViewTerritory] = useState(null);

  // Confirm status toggle
  const [confirmToggle, setConfirmToggle] = useState(null);
  const [toggling, setToggling] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dRes, lbRes, tRes] = await Promise.all([
        territoryApi.listDistricts({ limit: 20 }),
        territoryApi.listLocalBodies({
          limit: 50,
          ...(districtFilter ? { districtId: districtFilter } : {}),
        }),
        territoryApi.listTerritories({
          page,
          limit: 10,
          ...(districtFilter ? { districtId: districtFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        }),
      ]);
      setDistricts(dRes.data || []);
      setLocalBodies(lbRes.data || []);
      setTerritories(tRes.data || []);
      setMeta(tRes.meta || null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, districtFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLocalBodyChangeForTerritory = async (localBodyId) => {
    setTForm((prev) => ({ ...prev, localBodyId, wardIds: [] }));
    if (!localBodyId) {
      setAvailableWards([]);
      return;
    }
    try {
      const res = await territoryApi.listWards(localBodyId, { unassignedOnly: 'true' });
      setAvailableWards(res.data || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleCreateLocalBody = async (e) => {
    e.preventDefault();
    setSavingLb(true);
    setError(null);
    try {
      await territoryApi.createLocalBody({
        ...lbForm,
        totalWards: Number(lbForm.totalWards),
      });
      setLbModalOpen(false);
      setLbForm({
        districtId: '',
        type: 'GRAMA_PANCHAYAT',
        code: '',
        name: '',
        totalWards: 10,
        pinCode: '',
      });
      setSuccess('Local body and wards created successfully.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSavingLb(false);
    }
  };

  const handleCreateTerritory = async (e) => {
    e.preventDefault();
    setSavingT(true);
    setError(null);
    try {
      await territoryApi.createTerritory({
        code: tForm.code,
        name: tForm.name,
        localBodyId: tForm.localBodyId,
        ...(tForm.wardRange ? { wardRange: tForm.wardRange } : {}),
        ...(tForm.wardIds.length > 0 ? { wardIds: tForm.wardIds } : {}),
      });
      setTModalOpen(false);
      setTForm({ code: '', name: '', localBodyId: '', wardRange: '', wardIds: [] });
      setAvailableWards([]);
      setSuccess('Territory created successfully.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSavingT(false);
    }
  };

  const handleViewDetails = async (id) => {
    try {
      const res = await territoryApi.getTerritory(id);
      setViewTerritory(res.data);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmToggle) return;
    setToggling(true);
    try {
      await territoryApi.setTerritoryStatus(confirmToggle.id, !confirmToggle.isActive);
      setConfirmToggle(null);
      setSuccess('Territory status updated.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setToggling(false);
    }
  };

  const selectedLocalBody = localBodies.find((lb) => lb.id === tForm.localBodyId);

  const columns = [
    { key: 'code', header: 'Code' },
    { key: 'name', header: 'Territory Name' },
    {
      key: 'district',
      header: 'District',
      render: (row) => row.district?.name || '—',
    },
    {
      key: 'localBody',
      header: 'Local Body',
      render: (row) => `${row.localBody?.name || '—'} (${row.localBodyType})`,
    },
    {
      key: 'wards',
      header: 'Wards',
      render: (row) => row._count?.wards ?? 0,
    },
    {
      key: 'franchise',
      header: 'Franchise',
      render: (row) => row.franchise?.businessName || 'Unassigned',
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={Eye} onClick={() => handleViewDetails(row.id)}>
            Wards
          </Button>
          <Button variant="secondary" size="sm" icon={Power} onClick={() => setConfirmToggle(row)}>
            {row.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Territory & Geography Management"
        subtitle="Manage Kerala districts, local bodies, wards, and exclusive franchise territories."
        actions={
          <>
            <Button variant="secondary" icon={Plus} onClick={() => setLbModalOpen(true)}>
              Add Local Body
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setTModalOpen(true)}>
              Create Territory
            </Button>
          </>
        }
      />

      {error && (
        <AlertBanner
          variant="error"
          message={error.message}
          details={error.details}
          onClose={() => setError(null)}
        />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onClose={() => setSuccess('')} />
      )}

      {/* Filters */}
      <Card bodyClassName="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search territory code or name..."
              className="pl-9"
            />
          </div>
          <Select
            value={districtFilter}
            onChange={(e) => {
              setPage(1);
              setDistrictFilter(e.target.value);
            }}
            className="sm:w-72"
          >
            <option value="">All Kerala Districts ({districts.length})</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <DataTable
        columns={columns}
        rows={territories}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No territories found"
        emptyDescription="Create a local body and territory to allocate a franchise."
      />

      {/* Create Local Body Modal */}
      <Modal
        isOpen={lbModalOpen}
        onClose={() => setLbModalOpen(false)}
        title="Create Local Body"
      >
        <form onSubmit={handleCreateLocalBody} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">District</label>
            <select
              required
              value={lbForm.districtId}
              onChange={(e) => setLbForm({ ...lbForm, districtId: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select District</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Type</label>
              <select
                value={lbForm.type}
                onChange={(e) => setLbForm({ ...lbForm, type: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="GRAMA_PANCHAYAT">Grama Panchayat</option>
                <option value="MUNICIPALITY">Municipality</option>
                <option value="CORPORATION">Corporation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Total Wards</label>
              <input
                type="number"
                min={1}
                max={200}
                required
                value={lbForm.totalWards}
                onChange={(e) => setLbForm({ ...lbForm, totalWards: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Code</label>
              <input
                type="text"
                required
                placeholder="KL07-GP-CHELLANAM"
                value={lbForm.code}
                onChange={(e) => setLbForm({ ...lbForm, code: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">PIN Code</label>
              <input
                type="text"
                placeholder="682008"
                value={lbForm.pinCode}
                onChange={(e) => setLbForm({ ...lbForm, pinCode: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Local Body Name</label>
            <input
              type="text"
              required
              value={lbForm.name}
              onChange={(e) => setLbForm({ ...lbForm, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLbModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingLb}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {savingLb ? 'Creating...' : 'Create Local Body'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Territory Modal */}
      <Modal
        isOpen={tModalOpen}
        onClose={() => setTModalOpen(false)}
        title="Create Territory"
      >
        <form onSubmit={handleCreateTerritory} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Local Body</label>
            <select
              required
              value={tForm.localBodyId}
              onChange={(e) => handleLocalBodyChangeForTerritory(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Local Body</option>
              {localBodies.map((lb) => (
                <option key={lb.id} value={lb.id}>
                  {lb.name} ({lb.type})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Territory Code</label>
              <input
                type="text"
                required
                value={tForm.code}
                onChange={(e) => setTForm({ ...tForm, code: e.target.value })}
                placeholder="KL07-GP-002"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Ward Range</label>
              <input
                type="text"
                value={tForm.wardRange}
                onChange={(e) => setTForm({ ...tForm, wardRange: e.target.value })}
                placeholder="ALL or 1-5"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Territory Name</label>
            <input
              type="text"
              required
              value={tForm.name}
              onChange={(e) => setTForm({ ...tForm, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {selectedLocalBody && selectedLocalBody.type !== 'GRAMA_PANCHAYAT' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Select Unassigned Wards (
                {selectedLocalBody.type === 'MUNICIPALITY' ? '1–5 wards' : 'exactly 1 ward'})
              </label>
              <div className="mt-2 grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-3">
                {availableWards.map((w) => {
                  const checked = tForm.wardIds.includes(w.id);
                  return (
                    <label
                      key={w.id}
                      className="flex items-center gap-1.5 text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setTForm((prev) => ({
                            ...prev,
                            wardIds: checked
                              ? prev.wardIds.filter((id) => id !== w.id)
                              : [...prev.wardIds, w.id],
                          }));
                        }}
                      />
                      Ward {w.wardNumber}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingT}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {savingT ? 'Saving...' : 'Create Territory'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Territory Wards Modal */}
      <Modal
        isOpen={Boolean(viewTerritory)}
        onClose={() => setViewTerritory(null)}
        title={viewTerritory ? `${viewTerritory.name} (${viewTerritory.code})` : 'Territory'}
      >
        {viewTerritory && (
          <div className="space-y-3 text-sm">
            <p className="text-slate-600">
              District: <strong>{viewTerritory.district?.name}</strong> · Local Body:{' '}
              <strong>{viewTerritory.localBody?.name}</strong>
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(viewTerritory.wards || []).map((w) => (
                <div
                  key={w.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Ward {w.wardNumber}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmToggle)}
        onClose={() => setConfirmToggle(null)}
        onConfirm={handleToggleStatus}
        loading={toggling}
        variant={confirmToggle?.isActive ? 'danger' : 'primary'}
        title={confirmToggle?.isActive ? 'Deactivate Territory' : 'Activate Territory'}
        message={`Are you sure you want to ${
          confirmToggle?.isActive ? 'deactivate' : 'activate'
        } territory "${confirmToggle?.name}"?`}
      />
    </div>
  );
}
