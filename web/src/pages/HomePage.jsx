import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  CheckCircle2,
  MapPin,
  Shield,
  Users,
  Wrench,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

const SERVICE_CATEGORIES = [
  'Coconut Climbers',
  'Plumbers',
  'Electricians',
  'Carpenters',
  'Masons',
  'Taxi Drivers',
  'Auto Drivers',
  'Home Nursing',
  'Bystander Services',
  'Cleaning Services',
  'Agricultural Labour',
  'Delivery Helpers',
  'Mechanics',
  'Event Helpers',
  'Gardening Services',
  'Painting Services',
];

export default function HomePage() {
  const { user } = useAuth();
  const [apiStatus, setApiStatus] = useState({ state: 'checking', message: 'Checking API...' });

  useEffect(() => {
    let active = true;
    apiClient
      .get('/health')
      .then((res) => {
        if (active && res.data?.success) {
          setApiStatus({ state: 'online', message: 'Backend API Online' });
        }
      })
      .catch(() => {
        if (active) {
          setApiStatus({ state: 'offline', message: 'Backend API Offline' });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <section className="rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-blue-500 p-8 text-white shadow-lg sm:p-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
              <MapPin className="h-3.5 w-3.5" />
              <span>Kerala Panchayat-Level Verified Service Network</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
              Trusted Local Helpers in Your Panchayat
            </h1>
            <p className="mt-4 text-base text-blue-100 sm:text-lg">
              Book verified local workers through your Grama Panchayat, Municipality, or Corporation
              franchise hub.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to={user ? '/dashboard' : '/login'}
                className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-brand-700 shadow-sm hover:bg-blue-50"
              >
                {user ? 'Go to Dashboard' : 'Get Started'}
              </Link>
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Activity className="h-4 w-4" />
              <span>{apiStatus.message}</span>
            </div>
            <p className="mt-1 text-xs text-blue-100">
              {apiStatus.state === 'online'
                ? 'Connected to Express REST API'
                : 'Start backend server on port 5001'}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Users,
            title: 'Customer Portal',
            to: '/customer/login',
            desc: 'Mobile OTP login, ward-level worker search, and easy booking.',
          },
          {
            icon: Wrench,
            title: 'Service Provider',
            to: '/worker/login',
            desc: 'Document verification, job alerts, availability & payout tracking.',
          },
          {
            icon: Building2,
            title: 'Franchise Hub',
            to: '/franchise/login',
            desc: 'Exclusive Panchayat & ward territory management and verification.',
          },
          {
            icon: Shield,
            title: 'Super Admin',
            to: '/admin/login',
            desc: 'Kerala-wide districts, local bodies, commissions & audit control.',
          },
        ].map((card) => (
          <Link
            key={card.title}
            to={user ? '/dashboard' : card.to}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-brand-300 hover:bg-brand-50/30"
          >
            <card.icon className="h-7 w-7 text-brand-600" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">{card.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{card.desc}</p>
          </Link>
        ))}
      </section>

      <section className="mt-12">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Initial Service Categories (16)</h2>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SERVICE_CATEGORIES.map((categoryName) => (
            <div
              key={categoryName}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" />
              <span className="text-sm font-medium text-slate-800">{categoryName}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
