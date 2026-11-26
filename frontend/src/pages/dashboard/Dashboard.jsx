import { useEffect, useState } from 'react';
import {
  Users,
  CalendarCheck,
  Wallet,
  FileText,
  FileSpreadsheet,
  Loader2,
  Clock,
  CalendarDays,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { usePermission } from '../../hooks/usePermission';
import Badge from '../../components/ui/Badge';
import api from '../../api/axios';

const ADMIN_STAT_CONFIG = [
  { key: 'employees', label: 'Employees', icon: Users, color: 'bg-indigo-100 text-indigo-600', format: 'count' },
  { key: 'present_today', label: 'Present Today', icon: CalendarCheck, color: 'bg-green-100 text-green-600', format: 'count' },
  { key: 'payroll_mtd', label: 'Payroll (MTD)', icon: Wallet, color: 'bg-amber-100 text-amber-600', format: 'currency' },
  { key: 'open_invoices', label: 'Open Invoices', icon: FileText, color: 'bg-sky-100 text-sky-600', format: 'count' },
];

function formatStatValue(value, format) {
  if (value == null) return '—';
  if (format === 'currency') {
    return `£${Number(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (format === 'hours') {
    return Number(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return Number(value).toLocaleString();
}

const STATUS_VARIANTS = {
  done: 'success',
  failed: 'danger',
  processing: 'warning',
  pending: 'default',
  mapping: 'info',
};

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function RecentImports() {
  const [imports, setImports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get('/import');
        const list = data?.data ?? data ?? [];
        if (active) setImports(list.slice(0, 5));
      } catch {
        if (active) setImports([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="card p-6">
      <h2 className="mb-4 text-lg font-medium text-slate-800">Recent Imports</h2>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : imports.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">No imports yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2">File</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2 text-right">Rows</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {imports.map((imp) => (
                <tr key={imp.id}>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-primary" />
                      <span className="max-w-[16rem] truncate font-medium text-slate-700">
                        {imp.original_filename}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant={STATUS_VARIANTS[imp.status] || 'default'}>
                      {imp.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-slate-500">{formatDate(imp.created_at)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{imp.total_rows ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminDashboardStats() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get('/dashboard/stats');
        if (active) setStats(data?.data ?? data);
      } catch {
        if (active) setStats(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {ADMIN_STAT_CONFIG.map(({ key, label, icon: Icon, color, format }) => (
        <div key={key} className="card flex items-center gap-4 p-5">
          <div className={`flex h-12 w-12 items-center justify-center rounded-lg ${color}`}>
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-xl font-semibold text-slate-800 sm:text-2xl">
              {loading ? (
                <Loader2 className="inline h-5 w-5 animate-spin text-slate-300" />
              ) : (
                formatStatValue(stats?.[key], format)
              )}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function fmtPeriodDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function StaffDashboardStats() {
  const [stats, setStats] = useState({
    totalVisits: null,
    totalHours: null,
    todayVisits: null,
    todayHours: null,
  });
  const [currentPeriod, setCurrentPeriod] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const today = todayStr();
        const periodsRes = await api.get('/visits/mine/periods');
        const periodsPayload = periodsRes.data?.data ?? periodsRes.data ?? {};
        const list = Array.isArray(periodsPayload)
          ? periodsPayload
          : periodsPayload.periods ?? [];
        const current =
          (!Array.isArray(periodsPayload) && periodsPayload.current) ||
          list.find((p) => p.is_current) ||
          list[0] ||
          null;
        const [allRes, todayRes] = await Promise.all([
          api.get('/visits/mine', { params: { page: 1, pageSize: 1 } }),
          api.get('/visits/mine', {
            params: { date: today, page: 1, pageSize: 1 },
          }),
        ]);
        const all = allRes.data?.data ?? allRes.data ?? {};
        const tod = todayRes.data?.data ?? todayRes.data ?? {};
        if (active) {
          setCurrentPeriod(all.period || current || null);
          setStats({
            totalVisits: all.total ?? 0,
            totalHours: all.totalHours ?? 0,
            todayVisits: tod.total ?? 0,
            todayHours: tod.totalHours ?? 0,
          });
        }
      } catch {
        if (active) {
          setCurrentPeriod(null);
          setStats({
            totalVisits: 0,
            totalHours: 0,
            todayVisits: 0,
            todayHours: 0,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const cards = [
    {
      key: 'totalVisits',
      label: 'Period Visits',
      icon: CalendarCheck,
      color: 'bg-indigo-100 text-indigo-600',
      format: 'count',
    },
    {
      key: 'totalHours',
      label: 'Period Hours',
      icon: Clock,
      color: 'bg-emerald-100 text-emerald-600',
      format: 'hours',
    },
    {
      key: 'todayVisits',
      label: 'Visits Today',
      icon: CalendarDays,
      color: 'bg-sky-100 text-sky-600',
      format: 'count',
    },
    {
      key: 'todayHours',
      label: 'Hours Today',
      icon: Clock,
      color: 'bg-amber-100 text-amber-600',
      format: 'hours',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {currentPeriod && (
        <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-card sm:px-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Current assigned period
          </p>
          <p className="mt-1 break-words text-sm font-semibold text-slate-800">
            {currentPeriod.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {fmtPeriodDate(currentPeriod.start_date)} – {fmtPeriodDate(currentPeriod.end_date)}
          </p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map(({ key, label, icon: Icon, color, format }) => (
          <div
            key={key}
            className="card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-5"
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12 ${color}`}
            >
              <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 sm:text-sm">{label}</p>
              <p className="truncate text-lg font-semibold text-slate-800 sm:text-2xl">
                {loading ? (
                  <Loader2 className="inline h-5 w-5 animate-spin text-slate-300" />
                ) : (
                  formatStatValue(stats[key], format)
                )}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="card p-4 sm:p-5">
        <p className="text-sm text-slate-500">
          View your full rota on{' '}
          <Link to="/my-visits" className="font-medium text-primary hover:underline">
            My Visits
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const { isAdmin, hasPermission } = usePermission();
  const isCarer = Boolean(user?.linked_employee_id);
  // Linked staff (non-admin) get rota stats only — not organisation admin cards.
  const isStaffOnly = isCarer && !isAdmin;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="break-words text-xl font-semibold text-slate-800 sm:text-2xl">
          {isStaffOnly ? `Welcome back, ${user?.name || 'there'}` : 'Dashboard'}
        </h1>
        {isStaffOnly ? (
          <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-3 sm:mt-2 sm:px-4 sm:py-3.5">
            <p className="text-sm leading-relaxed text-slate-700">
              If you have any questions or need to request any changes to your rota, please contact
              the Care Coordinator directly via the office phone line.
            </p>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Overview of your organisation{user?.name ? `, ${user.name}` : ''}.
          </p>
        )}
      </div>

      {isStaffOnly ? <StaffDashboardStats /> : <AdminDashboardStats />}

      {!isStaffOnly && hasPermission('import', 'read') && <RecentImports />}

      {!isStaffOnly && isAdmin && (
        <div className="card p-6">
          <h2 className="mb-2 text-lg font-medium text-slate-800">Getting started</h2>
          <p className="text-sm text-slate-500">
            Use the sidebar to manage employees, roles and permissions. Navigation items adapt to
            your assigned permissions.
          </p>
        </div>
      )}
    </div>
  );
}
