import React, { useState, useEffect, lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationsProvider } from './context/NotificationsContext';
import { Layout } from './components/Layout/Layout';
import { LoginPage } from './pages/LoginPage';
import { CompanyLogo } from './components/Common/CompanyLogo';
import { PwaRuntime } from './components/Common/PwaRuntime';
import { Loader2 } from 'lucide-react';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then(module => ({ default: module.DashboardPage })));
const HRDashboardPage = lazy(() => import('./pages/HRDashboardPage').then(module => ({ default: module.HRDashboardPage })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then(module => ({ default: module.CalendarPage })));
const AttendanceTicketsPage = lazy(() => import('./pages/AttendanceTicketsPage').then(module => ({ default: module.AttendanceTicketsPage })));
const ResponsesPage = lazy(() => import('./pages/ResponsesPage').then(module => ({ default: module.ResponsesPage })));
const MyRequestsPage = lazy(() => import('./pages/MyRequestsPage').then(module => ({ default: module.MyRequestsPage })));
const HREmployeesPage = lazy(() => import('./pages/HREmployeesPage').then(module => ({ default: module.HREmployeesPage })));
const HRAttendancePage = lazy(() => import('./pages/HRAttendancePage').then(module => ({ default: module.HRAttendancePage })));
const HRCompanyRequestsPage = lazy(() => import('./pages/HRCompanyRequestsPage').then(module => ({ default: module.HRCompanyRequestsPage })));
const HolidaysPage = lazy(() => import('./pages/HolidaysPage').then(module => ({ default: module.HolidaysPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then(module => ({ default: module.NotificationsPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(module => ({ default: module.ProfilePage })));
const AdminApprovalsPage = lazy(() => import('./pages/AdminApprovalsPage').then(module => ({ default: module.AdminApprovalsPage })));
const SuperAdminRequestsPage = lazy(() => import('./components/SuperAdmin/SuperAdminRequestsPage').then(module => ({ default: module.SuperAdminRequestsPage })));
const SuperAdminReportsPage = lazy(() => import('./components/SuperAdmin/SuperAdminReportsPage').then(module => ({ default: module.SuperAdminReportsPage })));
const SuperAdminSettings = lazy(() => import('./components/SuperAdmin/SuperAdminSettings').then(module => ({ default: module.SuperAdminSettings })));
const PayrollDashboardPage = lazy(() => import('./pages/payroll/PayrollDashboardPage').then(module => ({ default: module.PayrollDashboardPage })));
const EmployeeSalaryPage = lazy(() => import('./pages/payroll/EmployeeSalaryPage').then(module => ({ default: module.EmployeeSalaryPage })));
const MonthlySalaryCalculationPage = lazy(() => import('./pages/payroll/MonthlySalaryCalculationPage').then(module => ({ default: module.MonthlySalaryCalculationPage })));
const SalaryHistoryPage = lazy(() => import('./pages/payroll/SalaryHistoryPage').then(module => ({ default: module.SalaryHistoryPage })));

function AppContent() {
  const { isAuthenticated, currentUser, isHR, isSuperAdmin, loading, error } = useAuth();
  const [currentTab, setCurrentTab] = useState('dashboard');

  // Whenever user changes or signs in, reset to appropriate initial tab (honoring PWA ?tab= shortcuts)
  useEffect(() => {
    if (currentUser) {
      const rawTab = typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('tab')
        : null;
      const requestedTab = rawTab
        ? rawTab.replace(/^web\+knooviq:\/\//i, '').replace(/^\/+|\/+$/g, '')
        : null;
      const allowedShortcuts = ['dashboard', 'calendar', 'my-requests', 'notifications', 'profile', 'hr-attendance'];
      if (requestedTab && allowedShortcuts.includes(requestedTab) && !(isHR && requestedTab === 'calendar')) {
        if (requestedTab === 'hr-attendance' && !isHR && !isSuperAdmin) {
          setCurrentTab('dashboard');
        } else {
          setCurrentTab(requestedTab === 'dashboard' && isHR ? 'hr-dashboard' : requestedTab);
        }
      } else if (isHR) {
        setCurrentTab('hr-dashboard');
      } else {
        setCurrentTab('dashboard');
      }
    }
  }, [currentUser?.id, isHR]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-black">
        <div className="flex flex-col items-center gap-3">
          <CompanyLogo variant="loading" />
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-xs font-black tracking-wider uppercase text-black">
            Loading your workspace…
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white p-4">
        <div className="p-6 bg-white rounded-2xl border border-rose-300 shadow-xl max-w-md text-center">
          <p className="text-black font-black mb-2">Authentication Error</p>
          <p className="text-xs text-slate-600 mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-white border-2 border-blue-600 text-black rounded-xl text-xs font-black hover:bg-blue-50"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  const renderPage = () => {
    const companyTabs = ['hr-employees', 'hr-add-employee', 'hr-attendance', 'hr-company-requests', 'payroll-dashboard', 'payroll-salaries', 'payroll-calculation', 'payroll-history'];
    const adminTabs = ['admin', 'office-location', 'admin-approvals'];
    const ticketTab = currentTab === 'tickets' && !isHR && !isSuperAdmin;
    if (ticketTab ||
        (companyTabs.includes(currentTab) && !isHR && !isSuperAdmin) ||
        (adminTabs.includes(currentTab) && !isSuperAdmin)) {
      return <p role="alert">You do not have access to this page.</p>;
    }
    switch (currentTab) {
      case 'admin':
        return <SuperAdminSettings key="users" initialTab="users" setTab={setCurrentTab} />;
      case 'hr-dashboard':
        return <HRDashboardPage setTab={setCurrentTab} />;
      case 'calendar':
        return isHR ? <HRDashboardPage setTab={setCurrentTab} /> : <CalendarPage />;
      case 'tickets':
        return <AttendanceTicketsPage />;
      case 'my-requests':
        return isSuperAdmin ? <SuperAdminRequestsPage /> : <MyRequestsPage />;
      case 'hr-employees':
        return <HREmployeesPage key="team" />;
      case 'hr-add-employee':
        return <HREmployeesPage key="add" openAdd />;
      case 'hr-attendance':
        return isSuperAdmin ? <SuperAdminReportsPage /> : <HRAttendancePage setTab={setCurrentTab} />;
      case 'hr-company-requests':
        return <HRCompanyRequestsPage />;
      case 'holidays':
        return <HolidaysPage />;
      case 'responses':
        return !isHR && !isSuperAdmin ? <ResponsesPage /> : <p role="alert">This page is for employee request responses.</p>;
      case 'notifications':
        return <NotificationsPage setTab={setCurrentTab} />;
      case 'profile':
        return <ProfilePage />;
      case 'office-location':
        return <SuperAdminSettings key="offices" setTab={setCurrentTab} />;
      case 'admin-approvals':
        return <AdminApprovalsPage setTab={setCurrentTab} />;
      case 'payroll-dashboard':
        return <PayrollDashboardPage setTab={setCurrentTab} />;
      case 'payroll-salaries':
        return <EmployeeSalaryPage />;
      case 'payroll-calculation':
        return <MonthlySalaryCalculationPage />;
      case 'payroll-history':
        return <SalaryHistoryPage />;
      default:
        return <DashboardPage setTab={setCurrentTab} />;
    }
  };

  return (
    <Layout currentTab={currentTab} setTab={setCurrentTab}>
      <Suspense fallback={<p role="status" className="sa-empty">Loading page…</p>}>
        {renderPage()}
      </Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <div className="app-blue-white">
      <PwaRuntime />
      <AuthProvider>
        <NotificationsProvider>
          <AppContent />
        </NotificationsProvider>
      </AuthProvider>
    </div>
  );
}
