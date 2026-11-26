import { NavLink } from 'react-router-dom';
import clsx from 'clsx';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  CalendarCheck,
  CalendarRange,
  Wallet,
  FileText,
  ShieldCheck,
  UserCog,
  Upload,
  LayoutTemplate,
  Search,
  Settings,
  HeartPulse,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { usePermission } from '../../hooks/usePermission';
import { useAuthStore } from '../../store/authStore';
import { canAccessStaffPayroll } from '../../constants/staffPayroll';

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, always: true },
  { label: 'My Visits', to: '/my-visits', icon: CalendarCheck, carerOnly: true },
  // Staff Payroll — only allowlisted users (e.g. hassan0114); own slips via /my-payslips.
  { label: 'Payroll', to: '/my-payslips', icon: Wallet, staffPayroll: true },
  { label: 'Employees', to: '/employees', icon: Users, module: 'employees' },
  { label: 'Clients', to: '/clients', icon: Users, module: 'clients' },
  { label: 'Rota PDF', to: '/rota-export', icon: FileText, module: 'visits' },
  { label: 'Care Staff Rota', to: '/visits', icon: CalendarDays, module: 'visits' },
  { label: 'PC Invoice Data', to: '/private-visits', icon: CalendarDays, module: 'visits' },
  { label: 'P Invoices', to: '/private-invoices', icon: FileText, module: 'invoices' },
  { label: 'Payroll Period', to: '/payroll-period', icon: Wallet, module: 'payroll' },
  { label: 'Payroll', to: '/payroll', icon: Wallet, module: 'payroll' },
  { label: 'UTR', to: '/utr', icon: FileText, module: 'payroll' },
  { label: 'Rota Periods', to: '/rota-periods', icon: CalendarRange, module: 'visits' },
  { label: 'Import Sheets', to: '/import', icon: Upload, module: 'import' },
  { label: 'Attendance', to: '/attendance', icon: CalendarCheck, module: 'attendance' },
  { label: 'Invoice Template', to: '/invoice-template', icon: LayoutTemplate, module: 'invoices' },
  { label: 'Invoices', to: '/invoices', icon: FileText, module: 'invoices' },
  { label: 'Users & Logins', to: '/users', icon: UserCog, adminOnly: true },
  { label: 'Roles & Permissions', to: '/roles', icon: ShieldCheck, adminOnly: true },
  { label: 'Page Builder', to: '/page-builder', icon: LayoutTemplate, module: 'page_builder' },
  { label: 'Search', to: '/search', icon: Search, hideForStaffOnly: true },
  { label: 'Settings', to: '/settings', icon: Settings, always: true },
];

function NavContent({ collapsed, onNavigate }) {
  const { hasPermission, isAdmin } = usePermission();
  const user = useAuthStore((s) => s.user);
  const isCarer = Boolean(user?.linked_employee_id);
  const isStaffOnly = isCarer && !isAdmin;

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.hideForStaffOnly && isStaffOnly) return false;
    // Only allowlisted staff (hassan0114) see Payroll; slips are their own via /my-payslips.
    if (item.staffPayroll) {
      return (
        Boolean(isCarer) &&
        !isAdmin &&
        !hasPermission('payroll', 'read') &&
        canAccessStaffPayroll(user)
      );
    }
    if (item.always) return true;
    if (item.carerOnly) return isCarer;
    if (item.adminOnly) return isAdmin;
    if (item.module) return hasPermission(item.module, 'read');
    if (item.hideForStaffOnly) return !isStaffOnly;
    return false;
  });

  return (
    <nav
      className={clsx(
        'scrollbar-hide flex-1 space-y-1 overflow-y-auto py-2',
        collapsed ? 'px-2' : 'px-3'
      )}
    >
      {visibleItems.map(({ label, to, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          title={collapsed ? label : undefined}
          onClick={onNavigate}
          className={({ isActive }) =>
            clsx(
              'flex items-center rounded-lg text-sm font-medium transition-colors',
              collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5',
              isActive
                ? 'bg-sidebar-active text-white'
                : 'text-sidebar-text hover:bg-white/10 hover:text-white'
            )
          }
        >
          <Icon className="h-5 w-5 shrink-0" />
          {!collapsed && <span>{label}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

function SidebarToggle({ collapsed, onToggle, className }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={clsx(
        'flex w-full items-center rounded-lg text-sidebar-text transition-colors hover:bg-white/10 hover:text-white',
        collapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5',
        className
      )}
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      title={collapsed ? 'Sidebar on' : 'Sidebar off'}
    >
      {collapsed ? (
        <PanelLeftOpen className="h-5 w-5 shrink-0" />
      ) : (
        <>
          <PanelLeftClose className="h-5 w-5 shrink-0" />
          <span className="text-sm font-medium">Sidebar</span>
          <span
            className={clsx(
              'ml-auto inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
              collapsed ? 'bg-white/20' : 'bg-primary'
            )}
            aria-hidden="true"
          >
            <span
              className={clsx(
                'h-4 w-4 rounded-full bg-white shadow transition-transform',
                collapsed ? 'translate-x-0' : 'translate-x-4'
              )}
            />
          </span>
        </>
      )}
    </button>
  );
}

export default function Sidebar({
  mobileOpen = false,
  collapsed = false,
  onClose,
  onToggleCollapsed,
}) {
  const close = () => onClose?.();

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className={clsx(
          'fixed inset-0 z-40 bg-slate-900/50 transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={close}
        aria-hidden="true"
      />

      {/* Mobile drawer */}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex w-64 max-w-[85vw] flex-col bg-sidebar text-sidebar-text transition-transform duration-200 lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-hidden={!mobileOpen}
      >
        <div className="flex items-center justify-between gap-2.5 px-5 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
              <HeartPulse className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-semibold text-white">CarePulse</span>
          </div>
          <button
            type="button"
            onClick={close}
            className="rounded-lg p-2 text-sidebar-text hover:bg-white/10 hover:text-white"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <NavContent collapsed={false} onNavigate={close} />
        <div className="border-t border-white/10 px-3 py-3">
          <div className="px-2 py-2 text-center text-xs text-sidebar-text/60">CarePulse v1.0</div>
        </div>
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={clsx(
          'hidden h-screen shrink-0 flex-col bg-sidebar text-sidebar-text transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[4.5rem]' : 'w-64'
        )}
      >
        <div
          className={clsx(
            'flex items-center py-5',
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-5'
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary">
            <HeartPulse className="h-5 w-5 text-white" />
          </div>
          {!collapsed && (
            <span className="truncate text-lg font-semibold text-white">CarePulse</span>
          )}
        </div>
        <NavContent collapsed={collapsed} />
        <div className="border-t border-white/10 px-2 py-3">
          <SidebarToggle collapsed={collapsed} onToggle={onToggleCollapsed} />
          {!collapsed && (
            <div className="px-3 pt-2 text-xs text-sidebar-text/60">CarePulse v1.0</div>
          )}
        </div>
      </aside>
    </>
  );
}
