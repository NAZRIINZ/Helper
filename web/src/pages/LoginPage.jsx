import { Link } from 'react-router-dom';
import { ArrowRight, LogOut, ShieldCheck, Users, Wrench } from 'lucide-react';
import { AlertBanner, Button, Card } from '../components/common';
import { getRoleHomePath } from '../components/routing/ProtectedRoute';
import { useAuth } from '../context/AuthContext';

const PORTALS = [
  {
    to: '/customer/login',
    title: 'Customer Login',
    authMethod: 'Mobile OTP',
    desc: 'Book trusted local helpers across Kerala Panchayats and track service status.',
    icon: Users,
  },
  {
    to: '/worker/login',
    title: 'Worker Login',
    authMethod: 'Mobile OTP',
    desc: 'Accept assigned jobs, manage weekly availability, and track payouts.',
    icon: Wrench,
  },
];

export default function LoginPage() {
  const { user, logout } = useAuth();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col px-4 py-10 sm:py-12">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Sign in to THE HELPER</h1>
        <p className="mt-2 text-sm text-slate-500">
          Choose Customer or Worker below to sign in or register with Mobile OTP.
        </p>
      </div>

      {user && (
        <div className="mb-6">
          <Card bodyClassName="p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <AlertBanner
                variant="info"
                title="Already Signed In"
                message={`Active session: ${user.fullName} (${user.role.replace(/_/g, ' ')})`}
              />
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  to={getRoleHomePath(user.role)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Button type="button" variant="secondary" size="sm" icon={LogOut} onClick={logout}>
                  Logout
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {PORTALS.map((portal) => {
          const Icon = portal.icon;
          return (
            <Link
              key={portal.to}
              to={portal.to}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-brand-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {portal.authMethod}
                </span>
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900 group-hover:text-brand-700">
                {portal.title}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{portal.desc}</p>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600">
                <span>Continue to {portal.title}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
