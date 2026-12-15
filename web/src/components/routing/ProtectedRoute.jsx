import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../common/LoadingSpinner';

export function getRoleHomePath(role) {
  switch (role) {
    case 'SUPER_ADMIN':
      return '/admin';
    case 'FRANCHISE_ADMIN':
    case 'FRANCHISE_STAFF':
      return '/franchise';
    case 'WORKER':
      return '/worker';
    case 'CUSTOMER':
      return '/customer';
    default:
      return '/dashboard';
  }
}

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner label="Checking your session..." fullHeight />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return children;
}
