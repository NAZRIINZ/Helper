import { ArrowLeft, FileQuestion, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, Card } from '../components/common';
import { getRoleHomePath } from '../components/routing/ProtectedRoute';
import { useAuth } from '../context/AuthContext';

export default function NotFoundPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const homePath = user ? getRoleHomePath(user.role) : '/';

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 py-12 text-center sm:py-16">
      <Card className="w-full" bodyClassName="p-6 sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <FileQuestion className="h-7 w-7" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">404 Error</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Page Not Found</h1>
        <p className="mt-2 text-sm text-slate-500">
          The page you are looking for does not exist or may have been moved.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate(-1)}>
            Go Back
          </Button>
          <Button variant="primary" icon={Home} onClick={() => navigate(homePath)}>
            {user ? 'Back to Dashboard' : 'Back to Home'}
          </Button>
        </div>
      </Card>
    </main>
  );
}
