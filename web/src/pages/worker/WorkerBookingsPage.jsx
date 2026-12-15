import { useCallback, useEffect, useState } from 'react';
import { Check, Eye, Navigation, Play, RefreshCw, X } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { bookingApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/common';

export default function WorkerBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  const [detailBooking, setDetailBooking] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [processing, setProcessing] = useState(false);

  // Complete Job Modal (supports optional finalAmount)
  const [completeModal, setCompleteModal] = useState(null);
  const [finalAmount, setFinalAmount] = useState('');
  const [completeNote, setCompleteNote] = useState('');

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

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setProcessing(true);
    setError(null);
    try {
      if (confirmAction.type === 'RESPOND') {
        await bookingApi.respondAssignment(confirmAction.booking.id, {
          action: confirmAction.action,
        });
        setSuccess(`Assignment ${confirmAction.action.toLowerCase()}ed.`);
      } else if (confirmAction.type === 'PROGRESS') {
        await bookingApi.updateProgress(confirmAction.booking.id, {
          status: confirmAction.status,
        });
        setSuccess(`Job status updated to ${confirmAction.status.replace(/_/g, ' ')}.`);
      }
      setConfirmAction(null);
      loadBookings();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setProcessing(false);
    }
  };

  const handleCompleteJob = async (e) => {
    e.preventDefault();
    if (!completeModal) return;
    setProcessing(true);
    setError(null);
    try {
      await bookingApi.updateProgress(completeModal.id, {
        status: 'COMPLETED',
        ...(finalAmount !== '' ? { finalAmount: Number(finalAmount) } : {}),
        ...(completeNote.trim() ? { note: completeNote.trim() } : {}),
      });
      setCompleteModal(null);
      setSuccess('Job marked as completed.');
      loadBookings();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setProcessing(false);
    }
  };

  const columns = [
    { key: 'bookingNumber', header: 'Booking #' },
    { key: 'service', header: 'Service', render: (r) => r.service?.name || '—' },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.customer?.user?.fullName}</p>
          <p className="text-xs text-slate-500">{r.customer?.user?.phone}</p>
        </div>
      ),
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
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="sm" icon={Eye} onClick={() => openDetails(r.id)}>
            Details
          </Button>

          {r.status === 'ASSIGNED' && (
            <>
              <Button
                variant="success"
                size="sm"
                icon={Check}
                onClick={() =>
                  setConfirmAction({
                    type: 'RESPOND',
                    action: 'ACCEPT',
                    booking: r,
                    title: 'Accept Job Request',
                    message: `Accept booking ${r.bookingNumber}?`,
                  })
                }
              >
                Accept
              </Button>
              <Button
                variant="danger"
                size="sm"
                icon={X}
                onClick={() =>
                  setConfirmAction({
                    type: 'RESPOND',
                    action: 'REJECT',
                    booking: r,
                    variant: 'danger',
                    title: 'Reject Job Request',
                    message: `Reject booking ${r.bookingNumber}? It will return to your franchise for reassignment.`,
                  })
                }
              >
                Reject
              </Button>
            </>
          )}

          {r.status === 'ACCEPTED' && (
            <Button
              variant="primary"
              size="sm"
              icon={Navigation}
              onClick={() =>
                setConfirmAction({
                  type: 'PROGRESS',
                  status: 'ON_THE_WAY',
                  booking: r,
                  title: 'Start Travel',
                  message: `Mark booking ${r.bookingNumber} as On The Way?`,
                })
              }
            >
              On the Way
            </Button>
          )}

          {(r.status === 'ACCEPTED' || r.status === 'ON_THE_WAY') && (
            <Button
              variant="primary"
              size="sm"
              icon={Play}
              onClick={() =>
                setConfirmAction({
                  type: 'PROGRESS',
                  status: 'IN_PROGRESS',
                  booking: r,
                  title: 'Start Work',
                  message: `Mark booking ${r.bookingNumber} as In Progress?`,
                })
              }
            >
              Start Work
            </Button>
          )}

          {r.status === 'IN_PROGRESS' && (
            <Button
              variant="success"
              size="sm"
              icon={Check}
              onClick={() => {
                setCompleteModal(r);
                setFinalAmount(String(r.quotedAmount ?? ''));
                setCompleteNote('');
              }}
            >
              Complete
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Bookings"
        subtitle="Accept or reject job offers and update live work progress."
        actions={
          <Button variant="secondary" icon={RefreshCw} onClick={loadBookings} disabled={loading}>
            Refresh
          </Button>
        }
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
        emptyTitle="No bookings assigned"
        emptyDescription="Assigned job requests will appear here."
      />

      {/* Details Modal */}
      <Modal
        isOpen={Boolean(detailBooking)}
        onClose={() => setDetailBooking(null)}
        title={detailBooking ? `Booking ${detailBooking.bookingNumber}` : 'Booking Details'}
        maxWidth="max-w-2xl"
      >
        {detailBooking && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Customer</p>
                <p className="font-medium">{detailBooking.customer?.user?.fullName}</p>
                <p className="text-xs text-slate-500">{detailBooking.customer?.user?.phone}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Service & Price</p>
                <p className="font-medium">{detailBooking.service?.name}</p>
                <p className="text-xs text-slate-500">
                  Quoted: ₹{detailBooking.quotedAmount}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-slate-500">Service Address</p>
                <p className="font-medium">{detailBooking.serviceAddress}</p>
                {detailBooking.landmark && (
                  <p className="text-xs text-slate-500">Landmark: {detailBooking.landmark}</p>
                )}
              </div>
              {detailBooking.requirementsNote && (
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500">Customer Notes</p>
                  <p className="text-slate-700">{detailBooking.requirementsNote}</p>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Status History</h4>
              <div className="space-y-1.5">
                {(detailBooking.statusHistory || []).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span>
                      {h.fromStatus ? `${h.fromStatus} → ` : ''}
                      <strong>{h.toStatus}</strong>
                    </span>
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

      {/* Complete Job Modal */}
      <Modal
        isOpen={Boolean(completeModal)}
        onClose={() => setCompleteModal(null)}
        title={`Complete Job — ${completeModal?.bookingNumber || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCompleteJob} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Final Amount (₹)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={finalAmount}
              onChange={(e) => setFinalAmount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Completion Note (optional)
            </label>
            <input
              type="text"
              value={completeNote}
              onChange={(e) => setCompleteNote(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompleteModal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={processing}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {processing ? 'Completing...' : 'Mark Completed'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
        loading={processing}
        variant={confirmAction?.variant || 'primary'}
        title={confirmAction?.title}
        message={confirmAction?.message}
      />
    </div>
  );
}
