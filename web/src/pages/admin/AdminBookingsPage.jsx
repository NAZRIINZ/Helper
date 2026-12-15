import { useCallback, useEffect, useState } from 'react';
import { Eye, UserPlus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { bookingApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  DataTable,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/common';

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  const [detailBooking, setDetailBooking] = useState(null);
  const [assignModal, setAssignModal] = useState(null);
  const [eligibleWorkers, setEligibleWorkers] = useState([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await bookingApi.list({
        page,
        limit: 10,
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setBookings(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const openDetails = async (id) => {
    try {
      const res = await bookingApi.getById(id);
      setDetailBooking(res.data);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const openAssign = async (booking) => {
    setAssignModal(booking);
    setSelectedWorkerId('');
    setAssignNote('');
    try {
      const res = await bookingApi.getEligibleWorkers(booking.id);
      setEligibleWorkers(res.data || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignModal || !selectedWorkerId) return;
    setAssigning(true);
    try {
      await bookingApi.assignWorker(assignModal.id, {
        workerId: selectedWorkerId,
        ...(assignNote ? { note: assignNote } : {}),
      });
      setAssignModal(null);
      setSuccess('Worker assigned to booking.');
      loadBookings();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setAssigning(false);
    }
  };

  const columns = [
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
      key: 'worker',
      header: 'Assigned Worker',
      render: (row) => row.assignedWorker?.user?.fullName || 'Unassigned',
    },
    {
      key: 'scheduledStart',
      header: 'Scheduled',
      render: (row) => new Date(row.scheduledStart).toLocaleString(),
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (row) => `₹${row.finalAmount ?? row.quotedAmount}`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={Eye} onClick={() => openDetails(row.id)}>
            Details
          </Button>
          {['PENDING', 'ASSIGNED', 'REJECTED'].includes(row.status) && (
            <Button variant="outline" size="sm" icon={UserPlus} onClick={() => openAssign(row)}>
              Assign
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Booking Management"
        subtitle="Monitor bookings across Kerala, inspect status history, and assign eligible workers."
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onClose={() => setSuccess('')} />
      )}

      <Card bodyClassName="p-4">
        <Select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="sm:w-64"
        >
          <option value="">All Statuses</option>
          {[
            'PENDING',
            'ASSIGNED',
            'ACCEPTED',
            'ON_THE_WAY',
            'IN_PROGRESS',
            'COMPLETED',
            'PAYMENT_PENDING',
            'PAYMENT_COMPLETED',
            'CANCELLED',
          ].map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </Select>
      </Card>

      <DataTable
        columns={columns}
        rows={bookings}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No bookings found"
        emptyDescription="Bookings will appear here once customers submit requests."
      />

      {/* Details & History Modal */}
      <Modal
        isOpen={Boolean(detailBooking)}
        onClose={() => setDetailBooking(null)}
        title={detailBooking ? `Booking ${detailBooking.bookingNumber}` : 'Booking Details'}
        maxWidth="max-w-2xl"
      >
        {detailBooking && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-xs text-slate-500">Customer</p>
                <p className="font-medium">{detailBooking.customer?.user?.fullName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Franchise</p>
                <p className="font-medium">{detailBooking.franchise?.businessName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Address</p>
                <p className="font-medium">{detailBooking.serviceAddress}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <StatusBadge status={detailBooking.status} />
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Status History</h4>
              <div className="space-y-2">
                {(detailBooking.statusHistory || []).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold">
                        {h.fromStatus ? `${h.fromStatus} → ` : ''}
                        {h.toStatus}
                      </span>
                      {h.note && <p className="text-slate-500">{h.note}</p>}
                    </div>
                    <span className="text-slate-400">
                      {new Date(h.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Assign Eligible Worker Modal */}
      <Modal
        isOpen={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title={`Assign Worker — ${assignModal?.bookingNumber || ''}`}
      >
        <form onSubmit={handleAssign} className="space-y-4">
          {eligibleWorkers.length === 0 ? (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              No eligible approved workers are currently available for this service, territory, and
              time slot.
            </p>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Eligible Workers ({eligibleWorkers.length})
              </label>
              <select
                required
                value={selectedWorkerId}
                onChange={(e) => setSelectedWorkerId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Worker</option>
                {eligibleWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.user?.fullName} ({w.user?.phone})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700">Assignment Note</label>
            <input
              type="text"
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              placeholder="Optional instructions"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssignModal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={assigning || eligibleWorkers.length === 0}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {assigning ? 'Assigning...' : 'Assign Worker'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
