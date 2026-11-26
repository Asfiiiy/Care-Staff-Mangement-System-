import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Search, Users, X } from 'lucide-react';
import Input from '../../components/ui/Input';
import api from '../../api/axios';
import { usePermission } from '../../hooks/usePermission';
import { sortByName } from '../../utils/sortByName';

function ymd(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// Quick date-range presets.
function presetRange(key) {
  const now = new Date();
  const start = (d) => ymd(d);
  if (key === 'today') return { from: ymd(now), to: ymd(now) };
  if (key === 'yesterday') {
    const y = new Date(now.getTime() - 86400000);
    return { from: ymd(y), to: ymd(y) };
  }
  if (key === 'week') {
    const day = (now.getDay() + 6) % 7; // Mon = 0
    const mon = new Date(now.getTime() - day * 86400000);
    return { from: start(mon), to: ymd(now) };
  }
  if (key === 'month') {
    return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
  }
  if (key === 'lastMonth') {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: ymd(first), to: ymd(last) };
  }
  return { from: '', to: '' };
}

const PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
];

const STATUS_META = {
  P: { label: 'P', title: 'Present', cls: 'bg-green-100 text-green-700 hover:bg-green-200' },
  A: { label: 'A', title: 'Absent', cls: 'bg-red-100 text-red-700 hover:bg-red-200' },
  H: { label: 'H', title: 'Holiday', cls: 'bg-amber-100 text-amber-700 hover:bg-amber-200' },
  SL: { label: 'SL', title: 'Sick leave', cls: 'bg-sky-100 text-sky-700 hover:bg-sky-200' },
  OFF: { label: 'OFF', title: 'Day off', cls: 'bg-slate-200 text-slate-600 hover:bg-slate-300' },
};
const CYCLE = ['P', 'A', 'H', 'SL', 'OFF'];

function fmtDay(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

export default function Attendance() {
  const { hasPermission, isAdmin } = usePermission();
  const canEdit =
    isAdmin || hasPermission('attendance', 'update') || hasPermission('attendance', 'create');

  const [employees, setEmployees] = useState([]);
  const [staffSearch, setStaffSearch] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rotaPeriodId, setRotaPeriodId] = useState('');
  const [periods, setPeriods] = useState([]);
  // false = follow the rota period calendar; true = a manual filter/preset is applied.
  const [filterTouched, setFilterTouched] = useState(false);

  const [grid, setGrid] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [savingCell, setSavingCell] = useState('');

  useEffect(() => {
    // Only staff added to attendance (from the Employees tab) are listed here.
    api
      .get('/employees', { params: { attendance: 1 } })
      .then(({ data }) => {
        const emp = data?.data ?? data ?? [];
        setEmployees(sortByName(Array.isArray(emp) ? emp : emp.rows ?? []));
      })
      .catch(() => {});
    Promise.all([api.get('/rota-periods'), api.get('/rota-periods/current')])
      .then(([allRes, curRes]) => {
        const list = allRes.data?.data ?? allRes.data ?? [];
        setPeriods(Array.isArray(list) ? list : []);
        const cur = curRes.data?.data ?? curRes.data;
        if (cur?.id) setRotaPeriodId(String(cur.id));
      })
      .catch(() => {});
  }, []);

  const filteredEmployees = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    const list = !q
      ? employees
      : employees.filter((e) =>
          `${e.first_name ?? ''} ${e.last_name ?? ''}`.toLowerCase().includes(q)
        );
    return sortByName(list);
  }, [employees, staffSearch]);

  function toggleStaff(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectedKey = [...selected].join(',');

  // When no manual date filter, use the selected rota period's calendar dates.
  useEffect(() => {
    if (filterTouched) return undefined;
    if (rotaPeriodId) {
      const p = periods.find((x) => String(x.id) === String(rotaPeriodId));
      if (p) {
        setFrom(String(p.start_date).slice(0, 10));
        setTo(String(p.end_date).slice(0, 10));
        return undefined;
      }
    }
    if (!selectedKey) {
      setFrom('');
      setTo('');
      return undefined;
    }
    let cancelled = false;
    api
      .get('/attendance/rota-range', {
        params: { employeeIds: selectedKey, rotaPeriodId: rotaPeriodId || undefined },
      })
      .then(({ data }) => {
        if (cancelled) return;
        const r = data?.data ?? data ?? {};
        setFrom(r.from || '');
        setTo(r.to || '');
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedKey, filterTouched, rotaPeriodId, periods]);

  // Auto-build the sheet from the rota whenever staff or the date range change.
  const refresh = useCallback(async () => {
    if (!selectedKey || !from || !to) {
      setGrid(null);
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const { data } = await api.post('/attendance/generate', {
        employeeIds: selectedKey,
        from,
        to,
        rotaPeriodId: rotaPeriodId ? Number(rotaPeriodId) : undefined,
      });
      setGrid(data?.data ?? data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to build attendance.');
    } finally {
      setGenerating(false);
    }
  }, [selectedKey, from, to, rotaPeriodId]);

  useEffect(() => {
    if (!selectedKey || !from || !to) {
      setGrid(null);
      return undefined;
    }
    const id = setTimeout(refresh, 350); // debounce rapid changes
    return () => clearTimeout(id);
  }, [refresh, selectedKey, from, to, rotaPeriodId]);

  function applyPreset(key) {
    const r = presetRange(key);
    setFilterTouched(true);
    setFrom(r.from);
    setTo(r.to);
  }

  function clearFilters() {
    setFilterTouched(false);
    // The rota-range effect will reapply the full rota span for current staff.
  }

  async function cycleCell(employeeId, date) {
    if (!canEdit) return;
    const current = grid?.cells?.[employeeId]?.[date] || '';
    const idx = CYCLE.indexOf(current);
    const nextStatus = CYCLE[(idx + 1) % CYCLE.length];
    const key = `${employeeId}|${date}`;
    setSavingCell(key);
    // optimistic update
    setGrid((prev) => ({
      ...prev,
      cells: {
        ...prev.cells,
        [employeeId]: { ...prev.cells[employeeId], [date]: nextStatus },
      },
    }));
    try {
      await api.put('/attendance/cell', { employee_id: employeeId, date, status: nextStatus });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update cell.');
      refresh(); // re-sync on failure
    } finally {
      setSavingCell('');
    }
  }

  // Per-staff totals for the footer.
  const totals = useMemo(() => {
    const out = {};
    if (!grid) return out;
    grid.staff.forEach((s) => {
      const counts = { P: 0, A: 0, H: 0, SL: 0, OFF: 0 };
      grid.dates.forEach((d) => {
        const st = grid.cells[s.employee_id]?.[d.date];
        if (st && counts[st] != null) counts[st] += 1;
      });
      out[s.employee_id] = counts;
    });
    return out;
  }, [grid]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Attendance</h1>
        <p className="text-sm text-slate-500">
          Built from the active rota for the selected period. Days with visits = Present,
          days without = Absent (matched by Employee ID). Only staff added on the Employees
          tab are included. Re-uploading a rota sheet updates attendance automatically.
        </p>
      </div>

      <div className="card space-y-4 p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Rota period</label>
            <select
              value={rotaPeriodId}
              onChange={(e) => {
                setFilterTouched(false);
                setRotaPeriodId(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Select period…</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({String(p.start_date).slice(0, 10)} – {String(p.end_date).slice(0, 10)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Staff picker */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
              <Users className="h-4 w-4 text-slate-400" /> Staff ({selected.size} selected)
            </label>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search staff..."
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200">
              {employees.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-slate-400">
                  No staff added to attendance yet. Go to the Employees tab and click
                  “Add” in the Attendance column.
                </p>
              ) : filteredEmployees.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-slate-400">No staff found.</p>
              ) : (
                filteredEmployees.map((e) => (
                  <label
                    key={e.employee_id}
                    className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary/30"
                      checked={selected.has(e.employee_id)}
                      onChange={() => toggleStaff(e.employee_id)}
                    />
                    <span className="text-slate-700">
                      {`${e.first_name ?? ''} ${e.last_name ?? ''}`.trim()}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          {/* Date range + presets */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {PRESETS.map((p) => {
                const r = presetRange(p.key);
                const active = filterTouched && r.from === from && r.to === to;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyPreset(p.key)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
              {filterTouched && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="flex items-center gap-1 rounded-full border border-transparent px-3 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear filters
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="From"
                type="date"
                value={from}
                onChange={(e) => {
                  setFilterTouched(true);
                  setFrom(e.target.value);
                }}
              />
              <Input
                label="To"
                type="date"
                value={to}
                onChange={(e) => {
                  setFilterTouched(true);
                  setTo(e.target.value);
                }}
              />
            </div>
            <p className="flex items-center gap-1.5 text-xs text-slate-400">
              {generating && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
              {generating
                ? 'Building sheet from the rota…'
                : filterTouched
                ? 'Filtered view. Clear filters to show the full period span.'
                : 'Showing the full rota period. Present / Absent fill in automatically — click a cell for Holiday / Sick / Off.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
        )}
      </div>

      {grid && grid.staff.length > 0 && grid.dates.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="font-medium text-slate-600">Legend:</span>
            {CYCLE.map((s) => (
              <span key={s} className={`rounded px-2 py-0.5 font-semibold ${STATUS_META[s].cls}`}>
                {STATUS_META[s].label} = {STATUS_META[s].title}
              </span>
            ))}
            {canEdit && <span className="text-slate-400">· click a cell to change</span>}
          </div>

          {/* Desktop matrix */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card md:block">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-600">
                    Date
                  </th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-600">Day</th>
                  {grid.staff.map((s) => (
                    <th
                      key={s.employee_id}
                      className="whitespace-nowrap px-3 py-2 text-center font-semibold text-slate-600"
                    >
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.dates.map((d) => (
                  <tr key={d.date} className="border-t border-slate-100">
                    <td className="sticky left-0 z-10 bg-white px-3 py-1.5 font-medium text-slate-700">
                      {fmtDay(d.date)}
                    </td>
                    <td className="px-3 py-1.5 text-slate-500">{d.day}</td>
                    {grid.staff.map((s) => {
                      const st = grid.cells[s.employee_id]?.[d.date] || '';
                      const meta = STATUS_META[st];
                      const key = `${s.employee_id}|${d.date}`;
                      return (
                        <td key={s.employee_id} className="px-2 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => cycleCell(s.employee_id, d.date)}
                            disabled={!canEdit || savingCell === key}
                            className={`min-h-[44px] min-w-[44px] rounded px-2 py-1 text-xs font-semibold transition-colors ${
                              meta ? meta.cls : 'bg-slate-50 text-slate-300 hover:bg-slate-100'
                            } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                            title={meta ? meta.title : 'Not set — click to mark'}
                          >
                            {savingCell === key ? '…' : meta ? meta.label : '–'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 text-xs">
                {CYCLE.map((s) => (
                  <tr key={s} className="border-t border-slate-100">
                    <td
                      className="sticky left-0 z-10 bg-slate-50 px-3 py-1 font-semibold text-slate-500"
                      colSpan={2}
                    >
                      Total {STATUS_META[s].title}
                    </td>
                    {grid.staff.map((st) => (
                      <td key={st.employee_id} className="px-3 py-1 text-center text-slate-600">
                        {totals[st.employee_id]?.[s] || 0}
                      </td>
                    ))}
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>

          {/* Mobile: one card per staff member */}
          <div className="space-y-4 md:hidden">
            {grid.staff.map((s) => (
              <div key={s.employee_id} className="card overflow-hidden">
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-2 font-semibold text-slate-800">
                  {s.name}
                </div>
                <ul className="divide-y divide-slate-100">
                  {grid.dates.map((d) => {
                    const st = grid.cells[s.employee_id]?.[d.date] || '';
                    const meta = STATUS_META[st];
                    const key = `${s.employee_id}|${d.date}`;
                    return (
                      <li
                        key={d.date}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        <span className="text-sm text-slate-700">
                          {fmtDay(d.date)}{' '}
                          <span className="text-slate-400">({d.day})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => cycleCell(s.employee_id, d.date)}
                          disabled={!canEdit || savingCell === key}
                          className={`min-h-[44px] min-w-[44px] rounded px-3 py-2 text-sm font-semibold transition-colors ${
                            meta ? meta.cls : 'bg-slate-50 text-slate-300 hover:bg-slate-100'
                          } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                          title={meta ? meta.title : 'Not set — tap to change'}
                        >
                          {savingCell === key ? '…' : meta ? meta.label : '–'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {!grid && !generating && (
        <div className="card p-10 text-center text-sm text-slate-400">
          Select one or more staff above — the attendance sheet builds automatically
          for the chosen date range.
        </div>
      )}

      {grid && (grid.staff.length === 0 || grid.dates.length === 0) && (
        <div className="card p-10 text-center text-sm text-slate-400">
          Nothing to show for this selection. Try a different date range.
        </div>
      )}
    </div>
  );
}
