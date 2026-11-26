import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, CalendarDays, Clock } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';

function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function fmtPeriodDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtTime(t) {
  if (!t) return '—';
  return String(t).slice(0, 5);
}

const EMPTY = { rows: [], total: 0, page: 1, pageSize: 50, totalPages: 1, totalHours: 0 };

export default function MyVisits() {
  const user = useAuthStore((s) => s.user);
  const [date, setDate] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [periodReady, setPeriodReady] = useState(false);
  const [currentPeriod, setCurrentPeriod] = useState(null);
  const [data, setData] = useState(EMPTY);
  const [linked, setLinked] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  useEffect(() => {
    api
      .get('/visits/mine/periods')
      .then(({ data: res }) => {
        const payload = res?.data ?? res ?? {};
        const list = Array.isArray(payload) ? payload : payload.periods ?? [];
        const arr = Array.isArray(list) ? list : [];
        const current =
          (!Array.isArray(payload) && payload.current) ||
          arr.find((p) => p.is_current) ||
          arr[0] ||
          null;
        setCurrentPeriod(current || null);
        if (current?.id != null) setPeriodFilter(String(current.id));
      })
      .catch(() => {})
      .finally(() => setPeriodReady(true));
  }, []);

  const load = useCallback(async () => {
    if (!periodReady) return;
    // Wait until current period is resolved so we never flash all/old visits.
    if (!periodFilter) {
      setData(EMPTY);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data: res } = await api.get('/visits/mine', {
        params: {
          date: date || undefined,
          page,
          pageSize,
        },
      });
      const payload = res?.data ?? res;
      if (payload?.period) setCurrentPeriod(payload.period);
      setData({
        rows: payload?.rows ?? [],
        total: payload?.total ?? 0,
        page: payload?.page ?? 1,
        pageSize: payload?.pageSize ?? pageSize,
        totalPages: payload?.totalPages ?? 1,
        totalHours: payload?.totalHours ?? 0,
      });
      setLinked(payload?.linked !== false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your visits.');
    } finally {
      setLoading(false);
    }
  }, [date, periodFilter, page, periodReady]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [date, periodFilter]);

  const rows = data.rows;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">My Visits</h1>
        <p className="text-sm text-slate-500">
          {user?.carer_name ? `${user.carer_name} · ` : ''}
          Your rota — read only.
        </p>
      </div>

      {!linked ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          Your login isn&apos;t linked to a carer record yet. Please ask your administrator to
          link your account so your visits appear here.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 sm:h-12 sm:w-12">
                <CalendarDays className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 sm:text-sm">Period Visits</p>
                <p className="truncate text-lg font-semibold text-slate-800 sm:text-2xl">
                  {loading ? (
                    <Loader2 className="inline h-5 w-5 animate-spin text-slate-300" />
                  ) : (
                    data.total.toLocaleString()
                  )}
                </p>
              </div>
            </div>
            <div className="card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 sm:h-12 sm:w-12">
                <Clock className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 sm:text-sm">Period Hours</p>
                <p className="truncate text-lg font-semibold text-slate-800 sm:text-2xl">
                  {loading ? (
                    <Loader2 className="inline h-5 w-5 animate-spin text-slate-300" />
                  ) : (
                    Number(data.totalHours || 0).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="min-w-0 w-full sm:w-auto sm:max-w-md">
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Current period
              </label>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                {currentPeriod ? (
                  <div className="min-w-0">
                    <p className="break-words font-medium">{currentPeriod.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {fmtPeriodDate(currentPeriod.start_date)} –{' '}
                      {fmtPeriodDate(currentPeriod.end_date)}
                    </p>
                  </div>
                ) : periodReady ? (
                  <span className="text-slate-400">No period assigned</span>
                ) : (
                  <Loader2 className="inline h-4 w-4 animate-spin text-slate-300" />
                )}
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => setDate('')}
                className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                  date === ''
                    ? 'border-primary bg-primary text-white'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                All dates
              </button>
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial">
                <CalendarDays className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-w-0 w-full sm:w-auto"
                />
                <button
                  type="button"
                  onClick={() => setDate(todayStr())}
                  className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Today
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-100 bg-white py-12 text-center text-slate-400 shadow-card">
              <Loader2 className="mx-auto h-5 w-5 animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-slate-100 bg-white py-12 text-center text-sm text-slate-400 shadow-card">
              {date || periodFilter
                ? 'No visits match your filters.'
                : 'No visits on your rota yet.'}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50">
                    <tr className="text-left font-semibold text-slate-600">
                      <th className="px-4 py-3 whitespace-nowrap">Client First Name</th>
                      <th className="px-4 py-3 whitespace-nowrap">Client Second Name</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Period</th>
                      <th className="px-4 py-3">Start</th>
                      <th className="px-4 py-3">End</th>
                      <th className="px-4 py-3 text-right">Minutes</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Call Time/HR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-slate-600">
                          {r.client_first_name || r.client_name?.split(' ')[0] || '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {r.client_last_name ||
                            (r.client_name?.includes(' ')
                              ? r.client_name.split(' ').slice(1).join(' ')
                              : '—')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          {fmtDate(r.visit_date)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{r.week_label || '—'}</td>
                        <td className="px-4 py-3 text-slate-600">{fmtTime(r.start_time)}</td>
                        <td className="px-4 py-3 text-slate-600">{fmtTime(r.end_time)}</td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {r.minutes != null ? Number(r.minutes) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-700">
                          {r.hours != null ? Number(r.hours).toFixed(2) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 text-sm text-slate-500">
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </Button>
                  <span>
                    Page {page} of {data.totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= data.totalPages || loading}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
