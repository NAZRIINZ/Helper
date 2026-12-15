import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { AlertBanner, Button, FormField, Input } from '../common';
import { getRoleHomePath } from '../routing/ProtectedRoute';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function PasswordLoginForm({
  expectedRoles,
  placeholderEmail = 'user@thehelper.in',
  securityNote,
  submitLabel = 'Sign In',
}) {
  const navigate = useNavigate();
  const { loginWithPassword } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await loginWithPassword(trimmedEmail, password, { expectedRoles });
      navigate(getRoleHomePath(loggedUser?.role), { replace: true });
    } catch (err) {
      if (err?.code === 'ROLE_MISMATCH') {
        setError(err.message);
      } else {
        setError(extractApiError(err, 'Invalid email or password').message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <AlertBanner variant="error" message={error} onClose={() => setError('')} />}
      {securityNote && <AlertBanner variant="info" message={securityNote} />}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label="Email Address" htmlFor="auth-email" required>
          <Input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={placeholderEmail}
          />
        </FormField>

        <FormField label="Password" htmlFor="auth-password" required>
          <div className="relative">
            <Input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 focus:outline-none"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </FormField>

        <Button type="submit" fullWidth loading={submitting}>
          {submitting ? 'Signing in...' : submitLabel}
        </Button>
      </form>
    </div>
  );
}
