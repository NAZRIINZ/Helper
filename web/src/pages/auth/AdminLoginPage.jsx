import { useState } from 'react';
import { Building2, ShieldCheck } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout';
import PasswordLoginForm from '../../components/auth/PasswordLoginForm';

const ADMIN_OPTIONS = {
  franchise: {
    key: 'franchise',
    label: 'Franchise Admin / Staff',
    icon: Building2,
    badge: 'Franchise Hub Portal',
    title: 'Franchise Admin & Staff Sign In',
    subtitle:
      'Sign in with your franchise credentials to manage local workers, bookings, and settlements.',
    expectedRoles: ['FRANCHISE_ADMIN', 'FRANCHISE_STAFF'],
    placeholderEmail: 'franchise@thehelper.in',
    securityNote:
      'Supports authorized FRANCHISE_ADMIN and FRANCHISE_STAFF accounts only. Contact Super Admin for hub onboarding.',
    submitLabel: 'Sign In to Franchise Hub',
  },
  super_admin: {
    key: 'super_admin',
    label: 'Super Admin',
    icon: ShieldCheck,
    badge: 'Super Admin Console',
    title: 'THE HELPER Administration',
    subtitle:
      'Restricted sign-in for Kerala platform governance, territories, franchises, and finance.',
    expectedRoles: ['SUPER_ADMIN'],
    placeholderEmail: 'admin@thehelper.in',
    securityNote: 'Restricted access: only verified SUPER_ADMIN accounts can sign in here.',
    submitLabel: 'Sign In to Admin Console',
  },
};

export default function AdminLoginPage() {
  const [selectedOption, setSelectedOption] = useState('franchise');
  const activeConfig = ADMIN_OPTIONS[selectedOption];

  return (
    <AuthLayout
      icon={activeConfig.icon}
      badge={activeConfig.badge}
      title={activeConfig.title}
      subtitle={activeConfig.subtitle}
      footerLinks={[{ to: '/login', label: 'Customer & Worker Login' }]}
    >
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
        {Object.values(ADMIN_OPTIONS).map((option) => {
          const Icon = option.icon;
          const isActive = selectedOption === option.key;
          return (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedOption(option.key)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{option.label}</span>
            </button>
          );
        })}
      </div>

      <PasswordLoginForm
        key={activeConfig.key}
        expectedRoles={activeConfig.expectedRoles}
        placeholderEmail={activeConfig.placeholderEmail}
        securityNote={activeConfig.securityNote}
        submitLabel={activeConfig.submitLabel}
      />
    </AuthLayout>
  );
}
