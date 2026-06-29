import { useCallback, useEffect, useState } from 'react';
import { Loader2, CheckCircle2, Clock, CalendarDays } from 'lucide-react';
import Input from '../../components/ui/Input';
import Badge from '../../components/ui/Badge';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';

const STATUS = {
  scheduled: { label: 'Scheduled', variant: 'warning' },
  completed: { label: 'Completed', variant: 'success' },
  absent: { label: 'Absent', variant: 'danger' },
  cancelled: { label: 'Cancelled', variant: 'default' },
};

function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function fmtDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
}

// Stable per-day key (local time) for grouping.
function dayKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const t = (v) => (v ? String(v).slice(0, 5) : '—');

export default function MyVisits() {
  const user = useAuthStore((s) => s.user);
  // '' = show all of my visits; otherwise a single yyyy-mm-dd day.
  const [date, setDate] = useState('');
  const [rows, setRows] = useState([]);
  const [linked, setLinked] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/visits/mine', {
        params: date ? { date } : {},
      });
      const payload = data?.data ?? data;
      setRows(payload?.rows ?? []);
      setLinked(payload?.linked !== false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your visits.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  async function mark(id, status) {
    setSavingId(id);
    try {
      const { data } = await api.patch(`/visits/${id}/status`, { status });
      const updated = data?.data ?? data;
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...updated } : r)));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update visit.');
    } finally {
      setSavingId(null);
    }
  }

  const total = rows.length;
  const done = rows.filter((r) => r.status === 'completed').length;

  // Group visits by day so the carer sees every scheduled day at a glance.
  const groups = [];
  const indexByKey = new Map();
  for (const r of rows) {
    const key = dayKey(r.visit_date);
    if (!indexByKey.has(key)) {
      indexByKey.set(key, groups.length);
      groups.push({ key, label: fmtDate(r.visit_date), items: [] });
    }
    groups[indexByKey.get(key)].items.push(r);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">My Visits</h1>
        <p className="text-sm text-slate-500">
          {user?.carer_name ? `${user.carer_name} · ` : ''}Mark each visit complete as
          you finish it.
        </p>
      </div>

      {!linked ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          Your login isn't linked to a carer record yet. Please ask your administrator to
          link your account so your visits appear here.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setDate('')}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                date === ''
                  ? 'border-primary bg-primary text-white'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              All my visits
            </button>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-slate-400" />
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-auto"
              />
              <button
                onClick={() => setDate(todayStr())}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Today
              </button>
            </div>
            <div className="text-sm text-slate-500">
              <span className="font-semibold text-slate-800">{done}</span> of{' '}
              <span className="font-semibold text-slate-800">{total}</span> completed
              {date === '' ? ' (all dates)' : ''}
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-100 bg-white py-12 text-center text-slate-400 shadow-card">
              <Loader2 className="mx-auto h-5 w-5 animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-slate-100 bg-white py-12 text-center text-sm text-slate-400 shadow-card">
              {date === ''
                ? 'No visits assigned to you yet.'
                : 'No visits scheduled for this day.'}
            </div>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => {
                const groupDone = g.items.filter((r) => r.status === 'completed').length;
                return (
                  <div key={g.key}>
                    <div className="mb-2 flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-700">{g.label}</h2>
                      <span className="text-xs text-slate-400">
                        {groupDone}/{g.items.length} done
                      </span>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
                      <table className="min-w-full divide-y divide-slate-100 text-sm">
                        <thead className="bg-slate-50">
                          <tr className="text-left font-semibold text-slate-600">
                            <th className="px-4 py-3">Client</th>
                            <th className="px-4 py-3">Start</th>
                            <th className="px-4 py-3">End</th>
                            <th className="px-4 py-3 text-right">Hours</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {g.items.map((r) => {
                            const s = STATUS[r.status] || STATUS.scheduled;
                            return (
                              <tr key={r.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3 font-medium text-slate-700">
                                  {r.client_name || '—'}
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                                    {t(r.start_time)}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-slate-600">{t(r.end_time)}</td>
                                <td className="px-4 py-3 text-right text-slate-600">
                                  {r.hours != null ? Number(r.hours).toFixed(2) : '—'}
                                </td>
                                <td className="px-4 py-3">
                                  <Badge variant={s.variant}>{s.label}</Badge>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {r.status === 'completed' ? (
                                    <span className="inline-flex items-center gap-1 text-sm text-green-600">
                                      <CheckCircle2 className="h-4 w-4" /> Done
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() => mark(r.id, 'completed')}
                                      disabled={savingId === r.id}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-60"
                                    >
                                      {savingId === r.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="h-4 w-4" />
                                      )}
                                      Mark complete
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
