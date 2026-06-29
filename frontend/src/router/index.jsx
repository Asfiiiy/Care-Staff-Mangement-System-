import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { createBrowserRouter } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { usePermission } from '../hooks/usePermission';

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
import Attendance from '../pages/attendance/Attendance';
import MyAttendance from '../pages/attendance/MyAttendance';
import PayrollList from '../pages/payroll/PayrollList';
import Payslip from '../pages/payroll/Payslip';
import MyPayslips from '../pages/payroll/MyPayslips';
import NotFound from '../pages/NotFound';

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
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: '/dashboard', element: <Dashboard /> },

          // Carer self-service: any authenticated user; page handles "not linked".
          { path: '/my-visits', element: <MyVisits /> },
          { path: '/my-attendance', element: <MyAttendance /> },
          { path: '/my-payslips', element: <MyPayslips /> },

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
            children: [{ path: '/visits', element: <VisitsList /> }],
          },

          {
            element: <PermissionRoute module="payroll" action="read" />,
            children: [{ path: '/payroll', element: <PayrollList /> }],
          },

          {
            element: <PermissionRoute module="attendance" action="read" />,
            children: [{ path: '/attendance', element: <Attendance /> }],
          },
          { path: '/invoices', element: <Placeholder title="Invoices" /> },
          {
            element: <PermissionRoute module="import" action="create" />,
            children: [{ path: '/import', element: <ImportSheet /> }],
          },
          { path: '/page-builder', element: <Placeholder title="Page Builder" /> },
          { path: '/search', element: <Placeholder title="Search" /> },
          { path: '/settings', element: <Placeholder title="Settings" /> },
        ],
      },

      // Standalone (no app chrome) so it prints cleanly.
      {
        element: <PermissionRoute module="payroll" action="read" />,
        children: [{ path: '/payslips/:id', element: <Payslip /> }],
      },
      // Carer's own payslip — authenticated only; the API scopes it to them.
      { path: '/my-payslips/:id', element: <Payslip /> },
    ],
  },
  { path: '*', element: <NotFound /> },
]);

export default router;
