import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import LoadingSpinner from './components/common/LoadingSpinner';
import AppShell from './components/layout/AppShell';
import ProtectedRoute from './components/routing/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const CustomerLoginPage = lazy(() => import('./pages/auth/CustomerLoginPage'));
const WorkerLoginPage = lazy(() => import('./pages/auth/WorkerLoginPage'));
const FranchiseLoginPage = lazy(() => import('./pages/auth/FranchiseLoginPage'));
const AdminLoginPage = lazy(() => import('./pages/auth/AdminLoginPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const AdminBookingsPage = lazy(() => import('./pages/admin/AdminBookingsPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminFinancePage = lazy(() => import('./pages/admin/AdminFinancePage'));
const AdminFranchisesPage = lazy(() => import('./pages/admin/AdminFranchisesPage'));
const AdminServicesPage = lazy(() => import('./pages/admin/AdminServicesPage'));
const AdminTerritoriesPage = lazy(() => import('./pages/admin/AdminTerritoriesPage'));
const AdminWorkersPage = lazy(() => import('./pages/admin/AdminWorkersPage'));

const FranchiseBookingsPage = lazy(() => import('./pages/franchise/FranchiseBookingsPage'));
const FranchiseDashboardPage = lazy(() => import('./pages/franchise/FranchiseDashboardPage'));
const FranchiseFinancePage = lazy(() => import('./pages/franchise/FranchiseFinancePage'));
const FranchiseWorkersPage = lazy(() => import('./pages/franchise/FranchiseWorkersPage'));

const WorkerAvailabilityPage = lazy(() => import('./pages/worker/WorkerAvailabilityPage'));
const WorkerBookingsPage = lazy(() => import('./pages/worker/WorkerBookingsPage'));
const WorkerDashboardPage = lazy(() => import('./pages/worker/WorkerDashboardPage'));
const WorkerEarningsPage = lazy(() => import('./pages/worker/WorkerEarningsPage'));
const WorkerProfilePage = lazy(() => import('./pages/worker/WorkerProfilePage'));
const WorkerServicesPage = lazy(() => import('./pages/worker/WorkerServicesPage'));

const CreateBookingPage = lazy(() => import('./pages/customer/CreateBookingPage'));
const CustomerBookingDetailsPage = lazy(() => import('./pages/customer/CustomerBookingDetailsPage'));
const CustomerBookingsPage = lazy(() => import('./pages/customer/CustomerBookingsPage'));
const CustomerDashboardPage = lazy(() => import('./pages/customer/CustomerDashboardPage'));
const CustomerPaymentsPage = lazy(() => import('./pages/customer/CustomerPaymentsPage'));
const CustomerServicesPage = lazy(() => import('./pages/customer/CustomerServicesPage'));

function PublicLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      {children}
    </div>
  );
}

function AdminRoute({ title, children }) {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
      <AppShell title={title}>{children}</AppShell>
    </ProtectedRoute>
  );
}

function FranchiseRoute({ title, children }) {
  return (
    <ProtectedRoute allowedRoles={['FRANCHISE_ADMIN', 'FRANCHISE_STAFF']}>
      <AppShell title={title}>{children}</AppShell>
    </ProtectedRoute>
  );
}

function WorkerRoute({ title, children }) {
  return (
    <ProtectedRoute allowedRoles={['WORKER']}>
      <AppShell title={title}>{children}</AppShell>
    </ProtectedRoute>
  );
}

function CustomerRoute({ title, children }) {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER']}>
      <AppShell title={title}>{children}</AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<LoadingSpinner label="Loading page..." fullHeight />}>
          <Routes>
          <Route
            path="/"
            element={
              <PublicLayout>
                <HomePage />
              </PublicLayout>
            }
          />
          <Route
            path="/login"
            element={
              <PublicLayout>
                <LoginPage />
              </PublicLayout>
            }
          />
          <Route
            path="/customer/login"
            element={
              <PublicLayout>
                <CustomerLoginPage />
              </PublicLayout>
            }
          />
          <Route
            path="/worker/login"
            element={
              <PublicLayout>
                <WorkerLoginPage />
              </PublicLayout>
            }
          />
          <Route
            path="/franchise/login"
            element={
              <PublicLayout>
                <FranchiseLoginPage />
              </PublicLayout>
            }
          />
          <Route
            path="/admin/login"
            element={
              <PublicLayout>
                <AdminLoginPage />
              </PublicLayout>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppShell title="Dashboard">
                  <DashboardPage />
                </AppShell>
              </ProtectedRoute>
            }
          />

          {/* Super Admin Portal */}
          <Route
            path="/admin"
            element={
              <AdminRoute title="Super Admin Dashboard">
                <AdminDashboardPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/territories"
            element={
              <AdminRoute title="Territories & Geography">
                <AdminTerritoriesPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/franchises"
            element={
              <AdminRoute title="Franchises & Staff">
                <AdminFranchisesPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/workers"
            element={
              <AdminRoute title="Workers & Verification">
                <AdminWorkersPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/services"
            element={
              <AdminRoute title="Services & Categories">
                <AdminServicesPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/bookings"
            element={
              <AdminRoute title="Bookings & Assignments">
                <AdminBookingsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/finance"
            element={
              <AdminRoute title="Finance & Settlements">
                <AdminFinancePage />
              </AdminRoute>
            }
          />

          {/* Franchise Portal */}
          <Route
            path="/franchise"
            element={
              <FranchiseRoute title="Franchise Dashboard">
                <FranchiseDashboardPage />
              </FranchiseRoute>
            }
          />
          <Route
            path="/franchise/workers"
            element={
              <FranchiseRoute title="Territory Workers">
                <FranchiseWorkersPage />
              </FranchiseRoute>
            }
          />
          <Route
            path="/franchise/bookings"
            element={
              <FranchiseRoute title="Territory Bookings">
                <FranchiseBookingsPage />
              </FranchiseRoute>
            }
          />
          <Route
            path="/franchise/finance"
            element={
              <FranchiseRoute title="Franchise Finance & Settlements">
                <FranchiseFinancePage />
              </FranchiseRoute>
            }
          />

          {/* Worker Portal */}
          <Route
            path="/worker"
            element={
              <WorkerRoute title="Worker Dashboard">
                <WorkerDashboardPage />
              </WorkerRoute>
            }
          />
          <Route
            path="/worker/profile"
            element={
              <WorkerRoute title="Profile & Documents">
                <WorkerProfilePage />
              </WorkerRoute>
            }
          />
          <Route
            path="/worker/services"
            element={
              <WorkerRoute title="My Services">
                <WorkerServicesPage />
              </WorkerRoute>
            }
          />
          <Route
            path="/worker/availability"
            element={
              <WorkerRoute title="Weekly Availability">
                <WorkerAvailabilityPage />
              </WorkerRoute>
            }
          />
          <Route
            path="/worker/bookings"
            element={
              <WorkerRoute title="My Assigned Bookings">
                <WorkerBookingsPage />
              </WorkerRoute>
            }
          />
          <Route
            path="/worker/earnings"
            element={
              <WorkerRoute title="Earnings & Payouts">
                <WorkerEarningsPage />
              </WorkerRoute>
            }
          />

          {/* Customer Portal */}
          <Route
            path="/customer"
            element={
              <CustomerRoute title="Customer Dashboard">
                <CustomerDashboardPage />
              </CustomerRoute>
            }
          />
          <Route
            path="/customer/services"
            element={
              <CustomerRoute title="Service Catalogue">
                <CustomerServicesPage />
              </CustomerRoute>
            }
          />
          <Route
            path="/customer/bookings"
            element={
              <CustomerRoute title="My Bookings">
                <CustomerBookingsPage />
              </CustomerRoute>
            }
          />
          <Route
            path="/customer/bookings/new"
            element={
              <CustomerRoute title="Create Booking">
                <CreateBookingPage />
              </CustomerRoute>
            }
          />
          <Route
            path="/customer/bookings/:id"
            element={
              <CustomerRoute title="Booking Details">
                <CustomerBookingDetailsPage />
              </CustomerRoute>
            }
          />
          <Route
            path="/customer/payments"
            element={
              <CustomerRoute title="Payment History">
                <CustomerPaymentsPage />
              </CustomerRoute>
            }
          />
          <Route
            path="*"
            element={
              <PublicLayout>
                <NotFoundPage />
              </PublicLayout>
            }
          />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
