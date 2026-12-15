import { Users } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout';
import OtpLoginForm from '../../components/auth/OtpLoginForm';

export default function CustomerLoginPage() {
  return (
    <AuthLayout
      icon={Users}
      badge="Customer Portal"
      title="Welcome back to THE HELPER"
      subtitle="Sign in with your mobile number to book verified local services in your Panchayat."
      footerLinks={[
        { to: '/worker/login', label: 'Worker Login' },
        { to: '/login', label: 'Customer & Worker Portals' },
      ]}
    >
      <OtpLoginForm
        role="CUSTOMER"
        expectedRoles={['CUSTOMER']}
        registerToggleLabel="New to THE HELPER? Register with Mobile OTP"
        signInToggleLabel="Already have a customer account? Sign in"
        registerNotice="A Customer profile will be created automatically once your mobile number is verified."
      />
    </AuthLayout>
  );
}
