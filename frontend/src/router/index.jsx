import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { createBrowserRouter } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { usePermission } from '../hooks/usePermission';
import { canAccessStaffPayroll } from '../constants/staffPayroll';

import AuthLayout from '../layouts/AuthLayout';
import DashboardLayout from '../layouts/DashboardLayout';

import Login from '../pages/auth/Login';
import Dashboard from '../pages/dashboard/Dashboard';
import EmployeeList from '../pages/employees/EmployeeList';
import EmployeeForm from '../pages/employees/EmployeeForm';
import RolesList from '../pages/roles/RolesList';
import RoleForm from '../pages/roles/RoleForm';
import UsersList from '../pages/users/UsersList';
import ImportSheet from '../pages/import/ImportSheet';
import VisitsList from '../pages/visits/VisitsList';
import MyVisits from '../pages/visits/MyVisits';
import RotaExport from '../pages/visits/RotaExport';
import RotaPeriods from '../pages/rota-periods/RotaPeriods';
import Attendance from '../pages/attendance/Attendance';
import MyAttendance from '../pages/attendance/MyAttendance';
import PayrollList from '../pages/payroll/PayrollList';
import PayrollPeriodList from '../pages/payroll/PayrollPeriodList';
import Payslip from '../pages/payroll/Payslip';
import MyPayslips from '../pages/payroll/MyPayslips';
import UtrList from '../pages/utr/UtrList';
import UtrForm from '../pages/utr/UtrForm';
import UtrView from '../pages/utr/UtrView';
import ClientList from '../pages/clients/ClientList';
import ClientForm from '../pages/clients/ClientForm';
import PrivateClientForm from '../pages/clients/PrivateClientForm';
import InvoiceList from '../pages/invoices/InvoiceList';
import InvoiceTemplate from '../pages/invoices/InvoiceTemplate';
import InvoiceView from '../pages/invoices/InvoiceView';
import PrivateVisitsList from '../pages/private-visits/PrivateVisitsList';
import PrivateInvoiceList from '../pages/private-invoices/PrivateInvoiceList';
import PrivateInvoiceView from '../pages/private-invoices/PrivateInvoiceView';
import Settings from '../pages/settings/Settings';
import NotFound from '../pages/NotFound';
import Landing from '../pages/Landing';
import LegalLayout from '../layouts/LegalLayout';
import PrivacyPolicy from '../pages/legal/PrivacyPolicy';
import TermsOfService from '../pages/legal/TermsOfService';
import CookiePolicy from '../pages/legal/CookiePolicy';

// --- Route guards -----------------------------------------------------

function ProtectedRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

function PublicOnlyRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

function PermissionRoute({ module, action = 'read', adminOnly = false }) {
  const { hasPermission, isAdmin } = usePermission();
  const allowed = adminOnly ? isAdmin : hasPermission(module, action);
  if (!allowed) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

/** Staff Payroll (own slips) — only allowlisted logins e.g. hassan0114. */
function StaffPayrollRoute() {
  const user = useAuthStore((s) => s.user);
  if (!canAccessStaffPayroll(user)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

// --- Simple placeholder for modules not yet implemented ---------------

function Placeholder({ title }) {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-slate-800">{title}</h1>
      <div className="card p-10 text-center text-slate-400">
        {title} module coming soon.
      </div>
    </div>
  );
}

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  {
    element: <LegalLayout />,
    children: [
      { path: '/privacy', element: <PrivacyPolicy /> },
      { path: '/terms', element: <TermsOfService /> },
      { path: '/cookies', element: <CookiePolicy /> },
    ],
  },
  {
    element: <PublicOnlyRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [{ path: '/login', element: <Login /> }],
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <DashboardLayout />,
        children: [
          { path: '/dashboard', element: <Dashboard /> },

          // Carer self-service: any authenticated user; page handles "not linked".
          { path: '/my-visits', element: <MyVisits /> },
          { path: '/my-attendance', element: <MyAttendance /> },
          {
            element: <StaffPayrollRoute />,
            children: [{ path: '/my-payslips', element: <MyPayslips /> }],
          },

          {
            element: <PermissionRoute module="clients" action="read" />,
            children: [
              { path: '/clients', element: <ClientList /> },
              { path: '/clients/new', element: <ClientForm /> },
              { path: '/clients/private/new', element: <PrivateClientForm /> },
              { path: '/clients/private/:id/edit', element: <PrivateClientForm /> },
              { path: '/clients/:id/edit', element: <ClientForm /> },
            ],
          },

          {
            element: <PermissionRoute module="employees" action="read" />,
            children: [
              { path: '/employees', element: <EmployeeList /> },
              { path: '/employees/new', element: <EmployeeForm /> },
              { path: '/employees/:id/edit', element: <EmployeeForm /> },
            ],
          },

          {
            element: <PermissionRoute adminOnly />,
            children: [
              { path: '/users', element: <UsersList /> },
              { path: '/roles', element: <RolesList /> },
              { path: '/roles/new', element: <RoleForm /> },
              { path: '/roles/:id/edit', element: <RoleForm /> },
            ],
          },

          {
            element: <PermissionRoute module="visits" action="read" />,
            children: [
              { path: '/visits', element: <VisitsList /> },
              { path: '/rota-export', element: <RotaExport /> },
              { path: '/private-visits', element: <PrivateVisitsList /> },
              { path: '/rota-periods', element: <RotaPeriods /> },
            ],
          },

          {
            element: <PermissionRoute module="payroll" action="read" />,
            children: [
              { path: '/payroll', element: <PayrollList /> },
              { path: '/payroll-period', element: <PayrollPeriodList /> },
              { path: '/utr', element: <UtrList /> },
              { path: '/utr/new', element: <UtrForm /> },
              { path: '/utr/:id', element: <UtrView /> },
            ],
          },

          {
            element: <PermissionRoute module="attendance" action="read" />,
            children: [{ path: '/attendance', element: <Attendance /> }],
          },
          {
            element: <PermissionRoute module="invoices" action="read" />,
            children: [
              { path: '/invoices', element: <InvoiceList /> },
              { path: '/private-invoices', element: <PrivateInvoiceList /> },
              { path: '/invoice-template', element: <InvoiceTemplate /> },
            ],
          },
          {
            element: <PermissionRoute module="import" action="create" />,
            children: [{ path: '/import', element: <ImportSheet /> }],
          },
          { path: '/page-builder', element: <Placeholder title="Page Builder" /> },
          { path: '/search', element: <Placeholder title="Search" /> },
          { path: '/settings', element: <Settings /> },
        ],
      },

      {
        element: <PermissionRoute module="invoices" action="read" />,
        children: [
          { path: '/invoices/:id', element: <InvoiceView /> },
          { path: '/private-invoices/:id', element: <PrivateInvoiceView /> },
        ],
      },
      // Standalone (no app chrome) so it prints cleanly.
      {
        element: <PermissionRoute module="payroll" action="read" />,
        children: [{ path: '/payslips/:id', element: <Payslip /> }],
      },
      // Carer's own payslip — allowlisted staff only; API scopes to their linked employee.
      {
        element: <StaffPayrollRoute />,
        children: [{ path: '/my-payslips/:id', element: <Payslip /> }],
      },
    ],
  },
  { path: '*', element: <NotFound /> },
]);

export default router;
