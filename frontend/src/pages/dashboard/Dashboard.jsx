import { useEffect, useState } from 'react';
import { Users, CalendarCheck, Wallet, FileText, FileSpreadsheet, Loader2 } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import Badge from '../../components/ui/Badge';
import api from '../../api/axios';

const STATS = [
  { label: 'Employees', value: '—', icon: Users, color: 'bg-indigo-100 text-indigo-600' },
  { label: 'Present Today', value: '—', icon: CalendarCheck, color: 'bg-green-100 text-green-600' },
  { label: 'Payroll (MTD)', value: '—', icon: Wallet, color: 'bg-amber-100 text-amber-600' },
  { label: 'Open Invoices', value: '—', icon: FileText, color: 'bg-sky-100 text-sky-600' },
];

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
                  <td className="px-3 py-2.5 text-slate-500">
                    {formatDate(imp.created_at)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600">
                    {imp.total_rows ?? 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">Dashboard</h1>
        <p className="text-sm text-slate-500">
          Overview of your organisation{user?.name ? `, ${user.name}` : ''}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STATS.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card flex items-center gap-4 p-5">
            <div className={`flex h-12 w-12 items-center justify-center rounded-lg ${color}`}>
              <Icon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">{label}</p>
              <p className="text-2xl font-semibold text-slate-800">{value}</p>
            </div>
          </div>
        ))}
      </div>

      <RecentImports />

      <div className="card p-6">
        <h2 className="mb-2 text-lg font-medium text-slate-800">
          Getting started
        </h2>
        <p className="text-sm text-slate-500">
          Use the sidebar to manage employees, roles and permissions. Navigation
          items adapt to your assigned permissions.
        </p>
      </div>
    </div>
  );
}
