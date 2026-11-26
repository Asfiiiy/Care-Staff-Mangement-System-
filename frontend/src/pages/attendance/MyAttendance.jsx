import { useCallback, useEffect, useState } from 'react';
import { Loader2, CalendarCheck } from 'lucide-react';
import Input from '../../components/ui/Input';
import Badge from '../../components/ui/Badge';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';

const STATUS_META = {
  P: { label: 'Present', variant: 'success' },
  A: { label: 'Absent', variant: 'danger' },
  H: { label: 'Holiday', variant: 'warning' },
  SL: { label: 'Sick leave', variant: 'default' },
  OFF: { label: 'Day off', variant: 'default' },
};

function fmtDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? dateStr
    : d.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
}

export default function MyAttendance() {
  const user = useAuthStore((s) => s.user);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [records, setRecords] = useState([]);
  const [linked, setLinked] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (from) params.from = from;
      if (to) params.to = to;
      const { data } = await api.get('/attendance/mine', { params });
      const payload = data?.data ?? data;
      setRecords(payload?.records ?? []);
      setLinked(payload?.linked !== false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your attendance.');
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = records.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">My Attendance</h1>
        <p className="text-sm text-slate-500">
          {user?.carer_name ? `${user.carer_name} · ` : ''}Attendance recorded by your
          office.
        </p>
      </div>

      {!linked ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          Your login isn't linked to a carer record yet. Please ask your administrator to
          link your account so your attendance appears here.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">From</label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">To</label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2 pb-0.5 text-xs">
              {Object.entries(counts).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600"
                >
                  {STATUS_META[k]?.label || k}: {v}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left font-semibold text-slate-600">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Day</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                      <CalendarCheck className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                      No attendance recorded yet.
                    </td>
                  </tr>
                ) : (
                  records.map((r) => {
                    const meta = STATUS_META[r.status] || { label: r.status, variant: 'default' };
                    return (
                      <tr key={`${r.date}`} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-700">{fmtDate(r.date)}</td>
                        <td className="px-4 py-3 text-slate-500">{r.day_of_week || '—'}</td>
                        <td className="px-4 py-3">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{r.notes || '—'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
