import { Navigate } from 'react-router-dom';
import { BadgeCheck, Building2, Phone, Shield } from 'lucide-react';
import { Card, LoadingSpinner } from '../components/common';
import { getRoleHomePath } from '../components/routing/ProtectedRoute';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner label="Loading your workspace..." fullHeight />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const target = getRoleHomePath(user.role);
  if (target !== '/dashboard') {
    return <Navigate to={target} replace />;
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Card bodyClassName="p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              <Shield className="h-3.5 w-3.5" />
              {user.role}
            </span>
            <h1 className="mt-3 text-2xl font-bold text-slate-900">
              Welcome, {user.fullName}
            </h1>
            <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
              <Phone className="h-4 w-4 text-slate-400" />
              {user.phone}
            </p>
          </div>

          {user.territoryId && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <div className="flex items-center gap-1.5 font-medium text-slate-700">
                <Building2 className="h-4 w-4 text-brand-600" />
                <span>Assigned Territory</span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-500">{user.territoryId}</p>
            </div>
          )}
        </div>

        <div className="mt-8 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-blue-900">
          <div className="flex items-center gap-2 font-semibold">
            <BadgeCheck className="h-4 w-4 text-brand-600" />
            <span>Authenticated Session Active</span>
          </div>
          <p className="mt-1 text-xs text-blue-800">
            Your JWT session and role-based access control are connected to the centralized Express
            + PostgreSQL backend.
          </p>
        </div>
      </Card>
    </main>
  );
}
