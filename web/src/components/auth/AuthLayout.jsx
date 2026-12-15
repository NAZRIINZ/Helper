import { Link } from 'react-router-dom';
import { ArrowRight, LogOut, ShieldCheck } from 'lucide-react';
import { AlertBanner, Button, Card } from '../common';
import { getRoleHomePath } from '../routing/ProtectedRoute';
import { useAuth } from '../../context/AuthContext';

export default function AuthLayout({
  icon: Icon = ShieldCheck,
  badge,
  title,
  subtitle,
  children,
  footerLinks = [],
}) {
  const { user, logout } = useAuth();

  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-4 py-8 sm:py-12">
      <Card bodyClassName="p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Icon className="h-6 w-6" />
          </div>
          {badge && (
            <span className="mb-2 inline-block rounded-full bg-brand-50 px-3 py-0.5 text-xs font-semibold text-brand-700">
              {badge}
            </span>
          )}
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}
        </div>

        {user && (
          <div className="mb-5 space-y-3">
            <AlertBanner
              variant="info"
              title="Active Session Detected"
              message={`You are currently signed in as ${user.fullName} (${user.role.replace(/_/g, ' ')}).`}
            />
            <div className="flex flex-wrap gap-2">
              <Link
                to={getRoleHomePath(user.role)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Button type="button" variant="secondary" size="sm" icon={LogOut} onClick={logout}>
                Logout
              </Button>
            </div>
          </div>
        )}

        {children}

        {footerLinks.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            <p className="mb-2 font-medium text-slate-600">Switch login portal</p>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
              {footerLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="font-medium text-brand-600 hover:text-brand-700 hover:underline"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </Card>
    </main>
  );
}
