import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { AlertBanner, Button, FormField, Input } from '../common';
import { getRoleHomePath } from '../routing/ProtectedRoute';

const RESEND_COOLDOWN_SECONDS = 30;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export default function OtpLoginForm({
  role,
  expectedRoles,
  registerToggleLabel,
  signInToggleLabel,
  registerNotice,
}) {
  const navigate = useNavigate();
  const { requestOtp, verifyOtp } = useAuth();

  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const sanitizedPhone = phone.replace(/\D/g, '').slice(0, 10);
  const purpose = isRegisterMode ? 'REGISTER' : 'LOGIN';

  const sendOtpRequest = async () => {
    setError('');
    setStatusMessage('');

    if (!INDIAN_MOBILE_REGEX.test(sanitizedPhone)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6-9.');
      return;
    }

    if (isRegisterMode && fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters) to register.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestOtp(sanitizedPhone, purpose);
      setOtpSent(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setDevOtpHint(res.devOtp || '');
      setStatusMessage(`OTP sent to +91 ${sanitizedPhone}.`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to send OTP').message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    await sendOtpRequest();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');

    const cleanedOtp = otp.trim();
    if (cleanedOtp.length < 4 || cleanedOtp.length > 8) {
      setError('Enter the 6-digit OTP sent to your mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await verifyOtp(
        {
          phone: sanitizedPhone,
          otp: cleanedOtp,
          purpose,
          ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
          role,
        },
        { expectedRoles }
      );
      navigate(getRoleHomePath(loggedUser?.role), { replace: true });
    } catch (err) {
      if (err?.code === 'ROLE_MISMATCH') {
        setError(err.message);
      } else {
        setError(extractApiError(err, 'OTP verification failed').message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetToPhoneStep = () => {
    setOtpSent(false);
    setOtp('');
    setDevOtpHint('');
    setStatusMessage('');
    setError('');
  };

  return (
    <div className="space-y-4">
      {error && <AlertBanner variant="error" message={error} onClose={() => setError('')} />}
      {statusMessage && !error && (
        <AlertBanner variant="success" message={statusMessage} onClose={() => setStatusMessage('')} />
      )}

      {!otpSent ? (
        <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
          <FormField label="Mobile Number" htmlFor={`otp-phone-${role}`} required>
            <div className="flex items-stretch">
              <span className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-600">
                +91
              </span>
              <Input
                id={`otp-phone-${role}`}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                required
                value={sanitizedPhone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="rounded-l-none"
              />
            </div>
          </FormField>

          {isRegisterMode && (
            <>
              <FormField label="Full Name" htmlFor={`otp-name-${role}`} required>
                <Input
                  id={`otp-name-${role}`}
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                />
              </FormField>
              {registerNotice && <AlertBanner variant="info" message={registerNotice} />}
            </>
          )}

          <Button type="submit" fullWidth loading={submitting}>
            {submitting
              ? 'Sending OTP...'
              : isRegisterMode
                ? 'Send Verification OTP'
                : 'Send OTP'}
          </Button>

          <div className="text-center text-xs text-slate-600">
            <button
              type="button"
              onClick={() => {
                setIsRegisterMode((prev) => !prev);
                setError('');
                setStatusMessage('');
              }}
              className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
            >
              {isRegisterMode ? signInToggleLabel : registerToggleLabel}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
          {devOtpHint && (
            <AlertBanner variant="info" message={`Development OTP: ${devOtpHint}`} />
          )}

          <FormField
            label="Enter 6-Digit OTP"
            htmlFor={`otp-code-${role}`}
            hint={`Sent to +91 ${sanitizedPhone}`}
            required
          >
            <Input
              id={`otp-code-${role}`}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="text-center text-base font-semibold tracking-[0.35em]"
            />
          </FormField>

          <Button type="submit" fullWidth loading={submitting}>
            {submitting
              ? 'Verifying...'
              : isRegisterMode
                ? 'Verify & Complete Registration'
                : 'Verify & Sign In'}
          </Button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={RefreshCw}
              disabled={cooldown > 0 || submitting}
              onClick={sendOtpRequest}
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={resetToPhoneStep}>
              Change mobile number
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
