import { NavLink } from 'react-router-dom';
import clsx from 'clsx';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  CalendarCheck,
  ClipboardCheck,
  Wallet,
  FileText,
  ShieldCheck,
  UserCog,
  Upload,
  LayoutTemplate,
  Search,
  Settings,
  HeartPulse,
} from 'lucide-react';
import { usePermission } from '../../hooks/usePermission';
import { useAuthStore } from '../../store/authStore';

/**
 * Navigation config. Each item is shown when:
 *   - always === true, OR
 *   - adminOnly === true and the user is an admin, OR
 *   - the user has read permission on `module`.
 */
const NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, always: true },
  { label: 'My Visits', to: '/my-visits', icon: CalendarCheck, carerOnly: true },
  { label: 'My Attendance', to: '/my-attendance', icon: ClipboardCheck, carerOnly: true },
  { label: 'My Payslips', to: '/my-payslips', icon: Wallet, carerOnly: true },
  { label: 'Employees', to: '/employees', icon: Users, module: 'employees' },
  { label: 'Care Visits', to: '/visits', icon: CalendarDays, module: 'visits' },
  { label: 'Attendance', to: '/attendance', icon: CalendarCheck, module: 'attendance' },
  { label: 'Payroll', to: '/payroll', icon: Wallet, module: 'payroll' },
  { label: 'Invoices', to: '/invoices', icon: FileText, module: 'invoices' },
  { label: 'Users & Logins', to: '/users', icon: UserCog, adminOnly: true },
  { label: 'Roles & Permissions', to: '/roles', icon: ShieldCheck, adminOnly: true },
  { label: 'Import Sheets', to: '/import', icon: Upload, module: 'import' },
  { label: 'Page Builder', to: '/page-builder', icon: LayoutTemplate, module: 'page_builder' },
  { label: 'Search', to: '/search', icon: Search, always: true },
  { label: 'Settings', to: '/settings', icon: Settings, always: true },
];

export default function Sidebar() {
  const { hasPermission, isAdmin } = usePermission();
  const isCarer = useAuthStore((s) => Boolean(s.user?.linked_employee_id));

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.always) return true;
    if (item.carerOnly) return isCarer;
    if (item.adminOnly) return isAdmin;
    if (item.module) return hasPermission(item.module, 'read');
    return false;
  });

  return (
    <aside className="flex h-screen w-64 flex-col bg-sidebar text-sidebar-text">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
          <HeartPulse className="h-5 w-5 text-white" />
        </div>
        <span className="text-lg font-semibold text-white">CarePulse</span>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {visibleItems.map(({ label, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-sidebar-active text-white'
                  : 'text-sidebar-text hover:bg-white/10 hover:text-white'
              )
            }
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="px-5 py-4 text-xs text-sidebar-text/60">
        CarePulse v1.0
      </div>
    </aside>
  );
}
