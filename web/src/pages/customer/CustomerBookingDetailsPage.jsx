import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CreditCard, MapPin, User } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { bookingApi, financeApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';

const DEMO_METHODS = [
  { id: 'UPI_DEMO', label: 'UPI (Demo)', desc: 'Simulated UPI confirmation — no real money charged' },
  { id: 'CARD_DEMO', label: 'Card (Demo)', desc: 'Simulated Card checkout — no card details required' },
  { id: 'CASH', label: 'Cash', desc: 'Record cash payment to service provider' },
];

export default function CustomerBookingDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [demoChannel, setDemoChannel] = useState('UPI_DEMO');
  const [paying, setPaying] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(null);
  const [paymentError, setPaymentError] = useState(null);

  const loadBooking = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await bookingApi.getById(id);
      setBooking(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  const handleConfirmDemoPayment = async (e) => {
    e.preventDefault();
    if (!booking || paying) return;
    setPaying(true);
    setPaymentError(null);
    setPaymentSuccess(null);
    try {
      const initRes = await financeApi.initiateDemoPayment({
        bookingId: booking.id,
        demoChannel,
      });
      const confirmRes = await financeApi.confirmDemoPayment({
        paymentId: initRes.data.id,
        outcome: 'SUCCESS',
      });
      setPaymentSuccess(confirmRes.data.payment);
      await loadBooking();
    } catch (err) {
      setPaymentError(extractApiError(err));
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading booking details..." fullHeight />;
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          to="/customer/bookings"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Bookings
        </Link>
        <AlertBanner variant="error" message={error.message} />
      </div>
    );
  }

  if (!booking) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/customer/bookings"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Bookings
        </Link>
        <StatusBadge status={booking.status} />
      </div>

      {location.state?.created && (
        <AlertBanner
          variant="success"
          title="Booking Created"
          message={`Your booking ${booking.bookingNumber} has been submitted to ${booking.franchise?.businessName}.`}
        />
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Booking Reference</p>
            <h2 className="text-2xl font-bold text-slate-900">{booking.bookingNumber}</h2>
            <p className="mt-1 text-sm text-slate-600">{booking.service?.name}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Amount</p>
            <p className="text-xl font-bold text-slate-900">
              ₹{booking.finalAmount ?? booking.quotedAmount}
            </p>
            {booking.finalAmount && (
              <p className="text-xs text-slate-500">Quoted: ₹{booking.quotedAmount}</p>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-2.5 text-sm">
            <Calendar className="mt-0.5 h-4 w-4 text-brand-600" />
            <div>
              <p className="text-xs text-slate-500">Schedule</p>
              <p className="font-medium text-slate-900">
                {new Date(booking.scheduledStart).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-sm">
            <MapPin className="mt-0.5 h-4 w-4 text-brand-600" />
            <div>
              <p className="text-xs text-slate-500">Service Address</p>
              <p className="font-medium text-slate-900">{booking.serviceAddress}</p>
              {booking.landmark && (
                <p className="text-xs text-slate-500">Landmark: {booking.landmark}</p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-sm">
            <User className="mt-0.5 h-4 w-4 text-brand-600" />
            <div>
              <p className="text-xs text-slate-500">Assigned Service Provider</p>
              <p className="font-medium text-slate-900">
                {booking.assignedWorker?.user?.fullName || 'Pending Assignment'}
              </p>
              {booking.assignedWorker?.user?.phone && (
                <p className="text-xs text-slate-500">{booking.assignedWorker.user.phone}</p>
              )}
            </div>
          </div>

          <div className="text-sm">
            <p className="text-xs text-slate-500">Local Franchise Hub</p>
            <p className="font-medium text-slate-900">{booking.franchise?.businessName}</p>
            <p className="text-xs text-slate-500">{booking.territory?.name}</p>
          </div>
        </div>

        {booking.requirementsNote && (
          <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
            <p className="text-xs font-medium text-slate-500">Your Notes</p>
            <p className="mt-0.5 text-slate-700">{booking.requirementsNote}</p>
          </div>
        )}
      </Card>

      {/* Demo Payment Section */}
      {(booking.status === 'COMPLETED' || booking.status === 'PAYMENT_PENDING') &&
        !paymentSuccess && (
          <Card className="border-blue-200">
            <form onSubmit={handleConfirmDemoPayment} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-brand-600" />
                  <h3 className="text-base font-semibold text-slate-900">
                    Complete Payment (Demo Mode)
                  </h3>
                </div>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                  DEMO GATEWAY
                </span>
              </div>

              <AlertBanner
                variant="info"
                message="Online payment methods are simulated for testing. No real money is charged and no card/UPI credentials are collected."
              />

              {paymentError && (
                <AlertBanner
                  variant="error"
                  message={paymentError.message}
                  onClose={() => setPaymentError(null)}
                />
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                {DEMO_METHODS.map((m) => (
                  <label
                    key={m.id}
                    className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                      demoChannel === m.id
                        ? 'border-brand-600 bg-brand-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <input
                        type="radio"
                        name="demoChannel"
                        value={m.id}
                        checked={demoChannel === m.id}
                        onChange={(e) => setDemoChannel(e.target.value)}
                      />
                      <span>{m.label}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{m.desc}</p>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div>
                  <p className="text-xs text-slate-500">Payable Amount (Backend Verified)</p>
                  <p className="text-lg font-bold text-slate-900">
                    ₹{booking.finalAmount ?? booking.quotedAmount}
                  </p>
                </div>
                <Button type="submit" variant="primary" loading={paying}>
                  {paying ? 'Processing Demo Payment...' : 'Confirm Demo Payment'}
                </Button>
              </div>
            </form>
          </Card>
        )}

      {paymentSuccess && (
        <AlertBanner
          variant="success"
          title="Demo Payment Confirmed (Simulated)"
          message={`₹${paymentSuccess.grossAmount} recorded via ${paymentSuccess.method}. Demo Reference: ${paymentSuccess.gatewayPaymentId}`}
        />
      )}

      {/* Status Timeline */}
      <Card title="Booking Status Timeline">
        <div className="space-y-3">
          {(booking.statusHistory || []).map((h) => (
            <div
              key={h.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={h.toStatus} />
                  {h.note && <span className="text-xs text-slate-600">{h.note}</span>}
                </div>
              </div>
              <span className="text-xs text-slate-400">
                {new Date(h.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
