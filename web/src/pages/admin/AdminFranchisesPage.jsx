import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, ShieldCheck, Users } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { franchiseApi, territoryApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  DataTable,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/common';

export default function AdminFranchisesPage() {
  const [franchises, setFranchises] = useState([]);
  const [unassignedTerritories, setUnassignedTerritories] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  // Create Franchise Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    franchiseCode: '',
    businessName: '',
    territoryId: '',
    contactPhone: '',
    contactEmail: '',
    officeAddress: '',
    ownerName: '',
    ownerPhone: '',
    ownerEmail: '',
    ownerPassword: '',
  });

  // Status Modal
  const [statusModal, setStatusModal] = useState(null);
  const [statusForm, setStatusForm] = useState({ status: 'APPROVED', isActive: true });
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Staff Modal
  const [staffModal, setStaffModal] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    designation: 'Coordinator',
  });
  const [savingStaff, setSavingStaff] = useState(false);

  const loadFranchises = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fRes, tRes] = await Promise.all([
        franchiseApi.list({
          page,
          limit: 10,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        }),
        territoryApi.listTerritories({ unassignedOnly: 'true', isActive: 'true', limit: 50 }),
      ]);
      setFranchises(fRes.data || []);
      setMeta(fRes.meta || null);
      setUnassignedTerritories(tRes.data || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadFranchises();
  }, [loadFranchises]);

  const handleCreateFranchise = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await franchiseApi.create({
        franchiseCode: form.franchiseCode,
        businessName: form.businessName,
        territoryId: form.territoryId,
        contactPhone: form.contactPhone,
        ...(form.contactEmail ? { contactEmail: form.contactEmail } : {}),
        officeAddress: form.officeAddress,
        owner: {
          fullName: form.ownerName,
          phone: form.ownerPhone,
          ...(form.ownerEmail ? { email: form.ownerEmail } : {}),
          ...(form.ownerPassword ? { password: form.ownerPassword } : {}),
        },
      });
      setCreateOpen(false);
      setSuccess('Franchise created successfully.');
      loadFranchises();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!statusModal) return;
    setUpdatingStatus(true);
    try {
      await franchiseApi.setStatus(statusModal.id, statusForm);
      setStatusModal(null);
      setSuccess('Franchise status updated.');
      loadFranchises();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const openStaffModal = async (franchise) => {
    setStaffModal(franchise);
    try {
      const res = await franchiseApi.listStaff(franchise.id);
      setStaffList(res.data || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!staffModal) return;
    setSavingStaff(true);
    try {
      await franchiseApi.addStaff(staffModal.id, {
        designation: staffForm.designation,
        user: {
          fullName: staffForm.fullName,
          phone: staffForm.phone,
          ...(staffForm.email ? { email: staffForm.email } : {}),
          ...(staffForm.password ? { password: staffForm.password } : {}),
        },
      });
      setStaffForm({ fullName: '', phone: '', email: '', password: '', designation: 'Coordinator' });
      const res = await franchiseApi.listStaff(staffModal.id);
      setStaffList(res.data || []);
      setSuccess('Staff member added.');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffActive = async (staff) => {
    if (!staffModal) return;
    try {
      await franchiseApi.updateStaff(staffModal.id, staff.id, { isActive: !staff.isActive });
      const res = await franchiseApi.listStaff(staffModal.id);
      setStaffList(res.data || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const columns = [
    { key: 'franchiseCode', header: 'Code' },
    { key: 'businessName', header: 'Business Name' },
    {
      key: 'territory',
      header: 'Territory',
      render: (row) => `${row.territory?.name || '—'} (${row.territory?.district?.name || ''})`,
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (row) => `${row.owner?.fullName || '—'} · ${row.owner?.phone || ''}`,
    },
    {
      key: 'status',
      header: 'Verification',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'isActive',
      header: 'Active',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={ShieldCheck}
            onClick={() => {
              setStatusModal(row);
              setStatusForm({ status: row.status, isActive: row.isActive });
            }}
          >
            Status
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Users}
            onClick={() => openStaffModal(row)}
          >
            Staff ({row._count?.staff ?? 0})
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Franchise Management"
        subtitle="Allocate exclusive territories, approve franchises, and manage franchise staff."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
            Create Franchise
          </Button>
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
              placeholder="Search franchise code or business name..."
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="sm:w-56"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="SUSPENDED">Suspended</option>
          </Select>
        </div>
      </Card>

      <DataTable
        columns={columns}
        rows={franchises}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No franchises found"
        emptyDescription="Create a franchise and assign it to an unassigned active territory."
      />

      {/* Create Franchise Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Franchise"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateFranchise} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Franchise Code</label>
              <input
                type="text"
                required
                value={form.franchiseCode}
                onChange={(e) => setForm({ ...form, franchiseCode: e.target.value })}
                placeholder="FR-KL07-002"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Territory</label>
              <select
                required
                value={form.territoryId}
                onChange={(e) => setForm({ ...form, territoryId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Unassigned Territory</option>
                {unassignedTerritories.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Business Name</label>
            <input
              type="text"
              required
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Contact Phone</label>
              <input
                type="tel"
                required
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                placeholder="9876543210"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Contact Email</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Office Address</label>
            <input
              type="text"
              required
              value={form.officeAddress}
              onChange={(e) => setForm({ ...form, officeAddress: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="border-t border-slate-200 pt-3">
            <p className="mb-2 text-xs font-semibold uppercase text-slate-500">
              Franchise Owner Account
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Owner Full Name"
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="tel"
                required
                placeholder="Owner Mobile (10 digits)"
                value={form.ownerPhone}
                onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                placeholder="Owner Email"
                value={form.ownerEmail}
                onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder="Initial Password"
                value={form.ownerPassword}
                onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {creating ? 'Creating...' : 'Create Franchise'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Status Modal */}
      <Modal
        isOpen={Boolean(statusModal)}
        onClose={() => setStatusModal(null)}
        title={`Update Status: ${statusModal?.businessName || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateStatus} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Verification Status</label>
            <select
              value={statusForm.status}
              onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="PENDING">PENDING</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={statusForm.isActive}
              onChange={(e) => setStatusForm({ ...statusForm, isActive: e.target.checked })}
            />
            Franchise Active
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStatusModal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updatingStatus}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {updatingStatus ? 'Updating...' : 'Save Status'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Staff Modal */}
      <Modal
        isOpen={Boolean(staffModal)}
        onClose={() => setStaffModal(null)}
        title={`Staff — ${staffModal?.businessName || ''}`}
        maxWidth="max-w-xl"
      >
        <div className="space-y-5">
          <div className="space-y-2">
            {staffList.length === 0 ? (
              <p className="text-xs text-slate-500">No staff assigned yet.</p>
            ) : (
              staffList.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">{s.user?.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {s.designation} · {s.user?.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleStaffActive(s)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium"
                  >
                    {s.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddStaff} className="space-y-3 border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold uppercase text-slate-500">Add Staff Member</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={staffForm.fullName}
                onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="tel"
                required
                placeholder="Mobile (10 digits)"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Designation"
                value={staffForm.designation}
                onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder="Password (optional)"
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingStaff}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {savingStaff ? 'Adding...' : 'Add Staff'}
            </button>
          </form>
        </div>
      </Modal>
    </div>
  );
}
