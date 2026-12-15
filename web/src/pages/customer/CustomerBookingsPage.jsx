import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, Plus, RefreshCw, XCircle } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { bookingApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  FormField,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/common';

const CANCELLABLE_STATUSES = ['PENDING', 'ASSIGNED', 'ACCEPTED', 'ON_THE_WAY'];

export default function CustomerBookingsPage() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  // Cancel modal + confirmation
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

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

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !cancelReason.trim()) return;
    setCancelling(true);
    setError(null);
    try {
      await bookingApi.cancel(cancelTarget.id, cancelReason.trim());
      setConfirmCancelOpen(false);
      setCancelTarget(null);
      setCancelReason('');
      setSuccess('Booking cancelled.');
      loadBookings();
    } catch (err) {
      setError(extractApiError(err));
      setConfirmCancelOpen(false);
    } finally {
      setCancelling(false);
    }
  };

  const columns = [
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
      key: 'amount',
      header: 'Amount',
      render: (r) => `₹${r.finalAmount ?? r.quotedAmount}`,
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
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={Eye}
            onClick={() => navigate(`/customer/bookings/${r.id}`)}
          >
            Details
          </Button>
          {CANCELLABLE_STATUSES.includes(r.status) && (
            <Button
              variant="secondary"
              size="sm"
              icon={XCircle}
              onClick={() => {
                setCancelTarget(r);
                setCancelReason('');
              }}
              className="border-red-200 text-red-600 hover:bg-red-50"
            >
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Bookings"
        subtitle="Track your service requests, assigned workers, and status updates."
        actions={
          <>
            <Button variant="primary" icon={Plus} onClick={() => navigate('/customer/bookings/new')}>
              New Booking
            </Button>
            <Button variant="secondary" icon={RefreshCw} onClick={loadBookings} disabled={loading}>
              Refresh
            </Button>
          </>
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
        emptyDescription="Create a new booking to get started."
      />

      {/* Reason Modal */}
      <Modal
        isOpen={Boolean(cancelTarget) && !confirmCancelOpen}
        onClose={() => setCancelTarget(null)}
        title={`Cancel Booking ${cancelTarget?.bookingNumber || ''}`}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmCancelOpen(true);
          }}
          className="space-y-4"
        >
          <FormField label="Cancellation Reason" htmlFor="cb-cancel-reason" required>
            <Textarea
              id="cb-cancel-reason"
              required
              minLength={3}
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Please tell us why you are cancelling..."
            />
          </FormField>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep Booking
            </Button>
            <Button type="submit" variant="danger">
              Continue
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        onConfirm={handleConfirmCancel}
        loading={cancelling}
        variant="danger"
        title="Confirm Cancellation"
        message={`Are you sure you want to cancel booking ${cancelTarget?.bookingNumber}?`}
        confirmLabel="Yes, Cancel Booking"
      />
    </div>
  );
}
