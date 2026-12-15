import { Building2 } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout';
import PasswordLoginForm from '../../components/auth/PasswordLoginForm';

export default function FranchiseLoginPage() {
  return (
    <AuthLayout
      icon={Building2}
      badge="Franchise Hub Portal"
      title="Franchise Admin & Staff Sign In"
      subtitle="Sign in with your franchise credentials to manage local workers, bookings, and settlements."
      footerLinks={[
        { to: '/customer/login', label: 'Customer Login' },
        { to: '/worker/login', label: 'Worker Login' },
        { to: '/admin/login', label: 'Super Admin' },
        { to: '/login', label: 'All Portals' },
      ]}
    >
      <PasswordLoginForm
        expectedRoles={['FRANCHISE_ADMIN', 'FRANCHISE_STAFF']}
        placeholderEmail="franchise@thehelper.in"
        securityNote="Supports authorized FRANCHISE_ADMIN and FRANCHISE_STAFF accounts only. Contact Super Admin for hub onboarding."
        submitLabel="Sign In to Franchise Hub"
      />
    </AuthLayout>
  );
}
