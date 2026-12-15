import { Wrench } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout';
import OtpLoginForm from '../../components/auth/OtpLoginForm';

export default function WorkerLoginPage() {
  return (
    <AuthLayout
      icon={Wrench}
      badge="Service Provider Portal"
      title="Worker Sign In"
      subtitle="Sign in with your registered mobile number to manage job offers, schedules, and earnings."
      footerLinks={[
        { to: '/customer/login', label: 'Customer Login' },
        { to: '/login', label: 'Customer & Worker Portals' },
      ]}
    >
      <OtpLoginForm
        role="WORKER"
        expectedRoles={['WORKER']}
        registerToggleLabel="New Service Provider? Register mobile for onboarding"
        signInToggleLabel="Already registered as a Worker? Sign in"
        registerNotice="OTP verification creates your Worker account only. Your local Franchise Hub must register your Worker Profile and approve KYC documents before you can accept jobs."
      />
    </AuthLayout>
  );
}
