import { useEffect, useState, useCallback, useRef } from 'react';
import {
  CalendarDays,
  Clock,
  Users,
  HeartHandshake,
  Search,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  CheckCircle2,
  XCircle,
  Pencil,
  Trash2,
} from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import api from '../../api/axios';
import { usePermission } from '../../hooks/usePermission';

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtPeriodDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function cellChanged(v, field) {
  if (v.change_status !== 'modified') return false;
  return Array.isArray(v.changed_fields) && v.changed_fields.includes(field);
}

function rowHighlight(v) {
  if (v.change_status === 'modified') return 'bg-red-200 border-l-4 border-red-500';
  if (v.change_status === 'added') return 'bg-green-200 border-l-4 border-green-500';
  return '';
}

/** Yellow only on Start/End cells when the same carer has overlapping times. */
function timeConflictCell(v, chClass) {
  if (v.has_time_conflict) {
    return '!bg-yellow-300 text-yellow-950 font-semibold ring-1 ring-inset ring-yellow-500';
  }
  return chClass || 'text-slate-600';
}

function fmtTime(t) {
  if (!t) return '—';
  return String(t).slice(0, 5); // HH:MM
}

// Convert a stored date (ISO/datetime) into a yyyy-mm-dd value for <input type=date>.
function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const STAT_CARDS = [
  { key: 'visits', label: 'Total Visits', icon: CalendarDays, color: 'bg-indigo-100 text-indigo-600' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, color: 'bg-green-100 text-green-600' },
  { key: 'hours', label: 'Total Hours', icon: Clock, color: 'bg-amber-100 text-amber-600' },
  { key: 'carers', label: 'Carers', icon: Users, color: 'bg-sky-100 text-sky-600' },
];

const EMPTY_VISIT = {
  employee_id: '',
  client_id: '',
  visit_date: '',
  week_label: '',
  start_time: '',
  end_time: '',
  minutes: '',
  hours: '',
};

function sortCarers(list) {
  return [...list].sort((a, b) => {
    const an = `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim().toLowerCase();
    const bn = `${b.first_name ?? ''} ${b.last_name ?? ''}`.trim().toLowerCase();
    return an.localeCompare(bn);
  });
}

function sortClients(list) {
  return [...list].sort((a, b) => {
    const an = (
      a.display_name ||
      a.client_name ||
      a.client_short_name ||
      `${a.first_name ?? ''} ${a.last_name ?? ''}`
    )
      .trim()
      .toLowerCase();
    const bn = (
      b.display_name ||
      b.client_name ||
      b.client_short_name ||
      `${b.first_name ?? ''} ${b.last_name ?? ''}`
    )
      .trim()
      .toLowerCase();
    return an.localeCompare(bn);
  });
}

function clientLabel(c) {
  const name =
    c.display_name ||
    c.client_name ||
    c.client_short_name ||
    `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim();
  return name ? `${name} (${c.client_id})` : c.client_id;
}

const STATUS_OPTIONS = [
  { value: 'absent', label: 'Absent' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'completed', label: 'Completed' },
  { value: 'scheduled', label: 'Scheduled' },
];

const PAGE_SIZE_OPTIONS = [
  { value: '50', label: '50 per page' },
  { value: '100', label: '100 per page' },
  { value: '250', label: '250 per page' },
  { value: '500', label: '500 per page' },
  { value: 'all', label: 'Show all' },
];

const FILTER_SELECT =
  'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30';

export default function VisitsList() {
  const { hasPermission } = usePermission();
  const canCreate = hasPermission('visits', 'create');
  const canUpdate = hasPermission('visits', 'update');
  const canDelete = hasPermission('visits', 'delete');

  const [stats, setStats] = useState(null);
  const [data, setData] = useState({ rows: [], total: 0, totalPages: 1, totalHours: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [carerFilter, setCarerFilter] = useState(''); // '' all, '__none__' unassigned, else employee_id
  const [clientFilter, setClientFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [periods, setPeriods] = useState([]);
  const [showArchived, setShowArchived] = useState(false);
  const [changesOnly, setChangesOnly] = useState(false);
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSizeChoice, setPageSizeChoice] = useState('50');
  const [savingId, setSavingId] = useState(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const isFirstLoad = useRef(true);

  const effectivePageSize = pageSizeChoice === 'all' ? 'all' : Number(pageSizeChoice);
  const showingAll = pageSizeChoice === 'all';

  // Assign-visit modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [carers, setCarers] = useState([]);
  const [clients, setClients] = useState([]);
  const [form, setForm] = useState(EMPTY_VISIT);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Edit-visit modal (schedule: date/time/client)
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_VISIT);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  // Filters shared by the list query and bulk-delete (minus paging).
  const filterParams = useCallback(
    () => ({
      search: search || undefined,
      from: from || undefined,
      to: to || undefined,
      status: status || undefined,
      rotaPeriodId: periodFilter || undefined,
      activeOnly: showArchived ? '0' : '1',
      changesOnly: changesOnly ? '1' : undefined,
      conflictsOnly: conflictsOnly ? '1' : undefined,
      employeeId:
        carerFilter && carerFilter !== '__none__' ? carerFilter : undefined,
      unassigned: carerFilter === '__none__' ? 1 : undefined,
      clientId: clientFilter || undefined,
    }),
    [
      search,
      from,
      to,
      status,
      carerFilter,
      clientFilter,
      periodFilter,
      showArchived,
      changesOnly,
      conflictsOnly,
    ]
  );

  const hasActiveFilter = !!(
    search ||
    from ||
    to ||
    status ||
    carerFilter ||
    clientFilter ||
    periodFilter ||
    showArchived ||
    changesOnly ||
    conflictsOnly
  );

  // Debounce search so the table does not flash away on every keystroke.
  useEffect(() => {
    const id = setTimeout(() => setSearch(searchDraft.trim()), 350);
    return () => clearTimeout(id);
  }, [searchDraft]);

  const load = useCallback(async () => {
    if (isFirstLoad.current) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const { data: res } = await api.get('/visits', {
        params: { ...filterParams(), page, pageSize: effectivePageSize },
      });
      setData(res?.data ?? res);
      setSelected(new Set());
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load visits.');
    } finally {
      setLoading(false);
      setRefreshing(false);
      isFirstLoad.current = false;
    }
  }, [filterParams, page, effectivePageSize]);

  useEffect(() => {
    load();
  }, [load]);

  const loadStats = useCallback(() => {
    api
      .get('/visits/stats', { params: filterParams() })
      .then(({ data: res }) => setStats(res?.data ?? res))
      .catch(() => {});
  }, [filterParams]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Reset to page 1 whenever filters change.
  useEffect(() => {
    setPage(1);
  }, [search, from, to, status, carerFilter, clientFilter, periodFilter, showArchived, changesOnly, conflictsOnly, pageSizeChoice]);

  // Load carers, clients + periods for filter dropdowns (A–Z).
  useEffect(() => {
    api
      .get('/employees')
      .then(({ data }) => {
        const emp = data?.data ?? data ?? [];
        const list = Array.isArray(emp) ? emp : emp.rows ?? [];
        setCarers(sortCarers(list));
      })
      .catch(() => {});
    api
      .get('/clients')
      .then(({ data }) => {
        const list = data?.data ?? data ?? [];
        setClients(sortClients(Array.isArray(list) ? list : []));
      })
      .catch(() => {});
    api
      .get('/visits/periods')
      .then(({ data }) => {
        const list = data?.data ?? data ?? [];
        setPeriods(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
  }, []);

  async function openAssign() {
    setForm(EMPTY_VISIT);
    setFormError('');
    setAssignOpen(true);
    if (carers.length === 0 || clients.length === 0) {
      try {
        const [{ data: empRes }, { data: cliRes }] = await Promise.all([
          api.get('/employees'),
          api.get('/clients'),
        ]);
        const emp = empRes?.data ?? empRes ?? [];
        const list = Array.isArray(emp) ? emp : emp.rows ?? [];
        setCarers(sortCarers(list));
        const cli = cliRes?.data ?? cliRes ?? [];
        setClients(sortClients(Array.isArray(cli) ? cli : []));
      } catch {
        /* dropdowns optional */
      }
    }
  }

  const selectedCarer = carers.find((c) => c.employee_id === form.employee_id);
  const computedHours = (() => {
    if (!form.start_time || !form.end_time) return null;
    const [sh, sm] = form.start_time.split(':').map(Number);
    const [eh, em] = form.end_time.split(':').map(Number);
    let mins = eh * 60 + em - (sh * 60 + sm);
    if (mins < 0) mins += 24 * 60;
    return Math.round((mins / 60) * 100) / 100;
  })();
  const carerRate = selectedCarer?.hourly_rate != null ? Number(selectedCarer.hourly_rate) : null;
  const computedAmount =
    computedHours != null && carerRate != null
      ? (computedHours * carerRate).toFixed(2)
      : null;

  async function handleAssign(e) {
    e?.preventDefault();
    setFormError('');
    if (!form.employee_id || !form.visit_date) {
      setFormError('Carer and date are required.');
      return;
    }
    setSaving(true);
    try {
      const carer = carers.find((c) => c.employee_id === form.employee_id);
      const client = clients.find((c) => c.client_id === form.client_id);
      await api.post('/visits', {
        employee_id: form.employee_id,
        carer_first_name: carer?.first_name || undefined,
        carer_last_name: carer?.last_name || undefined,
        carer_name: carer
          ? `${carer.first_name ?? ''} ${carer.last_name ?? ''}`.trim()
          : undefined,
        client_id: form.client_id || undefined,
        client_first_name: client?.first_name || undefined,
        client_last_name: client?.last_name || undefined,
        client_name: client
          ? `${client.first_name ?? ''} ${client.last_name ?? ''}`.trim()
          : undefined,
        visit_date: form.visit_date,
        start_time: form.start_time || undefined,
        end_time: form.end_time || undefined,
      });
      setAssignOpen(false);
      load();
      loadStats();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to assign visit.');
    } finally {
      setSaving(false);
    }
  }

  async function mark(id, newStatus) {
    setSavingId(id);
    try {
      const { data: res } = await api.patch(`/visits/${id}/status`, { status: newStatus });
      const updated = res?.data ?? res;
      setData((prev) => ({
        ...prev,
        rows: prev.rows.map((r) => (r.id === id ? { ...r, ...updated } : r)),
      }));
      loadStats();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update visit.');
    } finally {
      setSavingId(null);
    }
  }

  async function deleteOne(v) {
    if (
      !window.confirm(
        `Delete this visit (${v.carer_name || 'carer'} → ${
          v.client_name || 'client'
        })? This cannot be undone.`
      )
    )
      return;
    setSavingId(v.id);
    try {
      await api.delete(`/visits/${v.id}`);
      setData((prev) => ({
        ...prev,
        rows: prev.rows.filter((r) => r.id !== v.id),
        total: Math.max((prev.total || 1) - 1, 0),
      }));
      loadStats();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete visit.');
    } finally {
      setSavingId(null);
    }
  }

  const allOnPageSelected =
    data.rows.length > 0 && data.rows.every((r) => selected.has(r.id));

  function toggleRow(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllOnPage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (data.rows.every((r) => next.has(r.id))) {
        data.rows.forEach((r) => next.delete(r.id));
      } else {
        data.rows.forEach((r) => next.add(r.id));
      }
      return next;
    });
  }

  async function deleteSelected() {
    if (selected.size === 0) return;
    if (
      !window.confirm(
        `Delete ${selected.size} selected visit(s)? This cannot be undone.`
      )
    )
      return;
    setBulkDeleting(true);
    setError('');
    try {
      await api.post('/visits/bulk-delete', { ids: [...selected] });
      setSelected(new Set());
      await load();
      loadStats();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete visits.');
    } finally {
      setBulkDeleting(false);
    }
  }

  async function bulkDelete() {
    const params = filterParams();
    const active = Object.values(params).some((v) => v !== undefined);
    if (!active) {
      setError('Apply a filter (carer, date, status…) before deleting in bulk.');
      return;
    }
    if (
      !window.confirm(
        `Delete ALL ${data.total} visit(s) matching the current filter? This cannot be undone.`
      )
    )
      return;
    setBulkDeleting(true);
    setError('');
    try {
      await api.post('/visits/bulk-delete', params);
      setPage(1);
      await load();
      loadStats();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete visits.');
    } finally {
      setBulkDeleting(false);
    }
  }

  async function openEdit(v) {
    setEditId(v.id);
    setEditForm({
      employee_id: v.employee_id || '',
      client_id: v.client_id || '',
      visit_date: toDateInput(v.visit_date),
      week_label: v.week_label || '',
      start_time: fmtTime(v.start_time) === '—' ? '' : fmtTime(v.start_time),
      end_time: fmtTime(v.end_time) === '—' ? '' : fmtTime(v.end_time),
      minutes: v.minutes != null && v.minutes !== '' ? String(v.minutes) : '',
      hours: v.hours != null && v.hours !== '' ? String(v.hours) : '',
    });
    setEditError('');
    setEditOpen(true);
  }

  async function handleEdit(e) {
    e?.preventDefault();
    setEditError('');
    if (!editForm.visit_date) {
      setEditError('A visit date is required.');
      return;
    }
    setEditSaving(true);
    try {
      const payload = {
        visit_date: editForm.visit_date,
        week_label: editForm.week_label || '',
        start_time: editForm.start_time || '',
        end_time: editForm.end_time || '',
      };
      if (editForm.minutes !== '' && editForm.minutes != null) {
        payload.minutes = Number(editForm.minutes);
      } else {
        payload.minutes = '';
      }
      if (editForm.hours !== '' && editForm.hours != null) {
        payload.hours = Number(editForm.hours);
      } else {
        payload.hours = '';
      }
      const { data: res } = await api.put(`/visits/${editId}`, payload);
      const updated = res?.data ?? res;
      setData((prev) => ({
        ...prev,
        rows: prev.rows.map((r) => (r.id === editId ? { ...r, ...updated } : r)),
      }));
      setEditOpen(false);
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update visit.');
    } finally {
      setEditSaving(false);
    }
  }

  const showActions = canUpdate || canDelete;
  // Base columns: Employee ID, Carer First/Second, Client First/Second, Address, Postal Code,
  // Date, Period, Start, End, Minutes, Call Time/HR (+ Actions / checkbox).
  const colSpan = (showActions ? 14 : 13) + (canDelete ? 1 : 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Care Staff Rota</h1>
          <p className="text-sm text-slate-500">
            Assign visits to carers and track completion.
          </p>
        </div>
        {canCreate && (
          <Button onClick={openAssign}>
            <Plus className="h-4 w-4" />
            Assign visit
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {STAT_CARDS.map(({ key, label, icon: Icon, color }) => (
          <div key={key} className="card flex items-center gap-4 p-5">
            <div className={`flex h-11 w-11 items-center justify-center rounded-lg ${color}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-slate-500">{label}</p>
              <p className="text-xl font-semibold text-slate-800">
                {stats
                  ? key === 'hours'
                    ? Number(stats[key]).toLocaleString(undefined, { maximumFractionDigits: 2 })
                    : Number(stats[key] ?? 0).toLocaleString()
                  : '—'}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-xl border border-slate-100 bg-white p-4 shadow-card">
        {/* Row 1: search + main filters */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sm:col-span-2 xl:col-span-1">
            <label htmlFor="visits-search" className="mb-1 block text-xs font-medium text-slate-500">
              Search
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                id="visits-search"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="Employee ID, carer or client…"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                style={{ paddingLeft: '2.5rem' }}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Carer</label>
            <select
              value={carerFilter}
              onChange={(e) => setCarerFilter(e.target.value)}
              className={FILTER_SELECT}
            >
              <option value="">All carers</option>
              <option value="__none__">Unassigned (old data)</option>
              {carers.map((c) => (
                <option key={c.employee_id} value={c.employee_id}>
                  {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Client</label>
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className={FILTER_SELECT}
            >
              <option value="">All clients</option>
              {clients.map((c) => (
                <option key={c.client_id} value={c.client_id}>
                  {clientLabel(c)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Period</label>
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className={FILTER_SELECT}
            >
              <option value="">All periods</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({fmtPeriodDate(p.start_date)} – {fmtPeriodDate(p.end_date)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: dates, status, options */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={FILTER_SELECT}>
              <option value="">All</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">From</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">To</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary/30"
              />
              Show archived only
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={changesOnly}
                onChange={(e) => setChangesOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary/30"
              />
              Show changes only
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={conflictsOnly}
                onChange={(e) => setConflictsOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-yellow-600 focus:ring-yellow-400/40"
              />
              Show time conflicts only
            </label>
          </div>
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-1 xl:col-span-2">
            {hasActiveFilter && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearchDraft('');
                  setSearch('');
                  setFrom('');
                  setTo('');
                  setStatus('');
                  setCarerFilter('');
                  setClientFilter('');
                  setPeriodFilter('');
                  setShowArchived(false);
                  setChangesOnly(false);
                  setConflictsOnly(false);
                }}
              >
                Clear all
              </Button>
            )}
            {canDelete && hasActiveFilter && (
              <Button
                variant="danger"
                loading={bulkDeleting}
                onClick={bulkDelete}
                title="Delete every visit matching the current filter"
              >
                <Trash2 className="h-4 w-4" />
                Delete matching ({data.total})
              </Button>
            )}
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="font-medium text-slate-700">Showing:</span>
            {search && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Search &ldquo;{search}&rdquo;
              </span>
            )}
            {clientFilter && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Client:{' '}
                {clientLabel(
                  clients.find((c) => c.client_id === clientFilter) || { client_id: clientFilter }
                )}
              </span>
            )}
            {carerFilter === '__none__' && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Unassigned carers
              </span>
            )}
            {carerFilter && carerFilter !== '__none__' && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Carer:{' '}
                {`${carers.find((c) => c.employee_id === carerFilter)?.first_name ?? ''} ${
                  carers.find((c) => c.employee_id === carerFilter)?.last_name ?? ''
                }`.trim() || carerFilter}
              </span>
            )}
            {periodFilter && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Period:{' '}
                {periods.find((p) => String(p.id) === String(periodFilter))?.name || periodFilter}
              </span>
            )}
            {status && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Status: {STATUS_OPTIONS.find((s) => s.value === status)?.label || status}
              </span>
            )}
            {(from || to) && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Dates: {from || '…'} – {to || '…'}
              </span>
            )}
            {showArchived && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Archived only
              </span>
            )}
            {changesOnly && (
              <span className="rounded-full bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200">
                Changes only
              </span>
            )}
            {conflictsOnly && (
              <span className="rounded-full bg-yellow-100 px-2.5 py-0.5 font-medium text-yellow-900 ring-1 ring-yellow-400">
                Time conflicts only
              </span>
            )}
            {refreshing && (
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                Updating…
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
        <button
          type="button"
          onClick={() => setConflictsOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition ring-1 ${
            conflictsOnly
              ? 'bg-yellow-300 text-yellow-950 ring-yellow-600 shadow-sm'
              : 'bg-white text-slate-600 ring-slate-200 hover:bg-yellow-50 hover:ring-yellow-400'
          }`}
          title="Show only visits with overlapping Start/End for the same carer"
        >
          <span className="inline-block h-3 w-3 rounded bg-yellow-300 ring-1 ring-yellow-500" />
          Start / End conflict (same carer, overlapping times)
          {conflictsOnly ? ' · ON' : ' · click to filter'}
        </button>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded bg-red-200 ring-1 ring-red-500" />
          Changed row (re-upload)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded bg-green-200 ring-1 ring-green-500" />
          New row (re-upload)
        </span>
      </div>

      {canDelete && selected.size > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm">
          <span className="font-medium text-slate-700">
            {selected.size} visit{selected.size === 1 ? '' : 's'} selected
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Clear selection
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={bulkDeleting}
              onClick={deleteSelected}
            >
              <Trash2 className="h-4 w-4" />
              Delete selected ({selected.size})
            </Button>
          </div>
        </div>
      )}

      <div className="relative overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
        {refreshing && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center bg-white/40 pt-16">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50">
            <tr className="text-left font-semibold text-slate-600">
              {canDelete && (
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all on page"
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 text-primary focus:ring-primary/30"
                    checked={allOnPageSelected}
                    onChange={toggleAllOnPage}
                    disabled={data.rows.length === 0}
                  />
                </th>
              )}
              <th className="px-4 py-3 whitespace-nowrap">Employee ID</th>
              <th className="px-4 py-3 whitespace-nowrap">Carer First Name</th>
              <th className="px-4 py-3 whitespace-nowrap">Carer Second Name</th>
              <th className="px-4 py-3 whitespace-nowrap">Client First Name</th>
              <th className="px-4 py-3 whitespace-nowrap">Client Second Name</th>
              <th className="px-4 py-3 whitespace-nowrap">Address</th>
              <th className="px-4 py-3 whitespace-nowrap">Postal Code</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3">Start</th>
              <th className="px-4 py-3">End</th>
              <th className="px-4 py-3 text-right">Minutes</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Call Time/HR</th>
              {showActions && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-10 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : data.rows.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-10 text-center text-slate-400">
                  {hasActiveFilter
                    ? 'No visits match the current search or filters.'
                    : 'No visits found. Import a rota sheet to get started.'}
                </td>
              </tr>
            ) : (
              data.rows.map((v) => {
                const hl = rowHighlight(v);
                const ch = (field) =>
                  cellChanged(v, field)
                    ? 'bg-red-300 text-red-950 font-bold'
                    : v.change_status === 'modified'
                      ? 'text-red-950'
                      : '';
                return (
                  <tr
                    key={v.id}
                    className={`${selected.has(v.id) ? 'bg-indigo-50/60' : hl || 'hover:bg-slate-50'}`}
                  >
                    {canDelete && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select visit"
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 text-primary focus:ring-primary/30"
                          checked={selected.has(v.id)}
                          onChange={() => toggleRow(v.id)}
                        />
                      </td>
                    )}
                    <td className={`px-4 py-3 font-medium whitespace-nowrap ${ch('employee_id') || 'text-slate-700'}`}>
                      {v.employee_id || '—'}
                    </td>
                    <td className={`px-4 py-3 ${ch('carer_first_name') || 'text-slate-600'}`}>
                      {v.carer_first_name || v.carer_name?.split(' ')[0] || '—'}
                    </td>
                    <td className={`px-4 py-3 ${ch('carer_last_name') || 'text-slate-600'}`}>
                      {v.carer_last_name ||
                        (v.carer_name?.includes(' ')
                          ? v.carer_name.split(' ').slice(1).join(' ')
                          : '—')}
                    </td>
                    <td className={`px-4 py-3 ${ch('client_first_name') || 'text-slate-600'}`}>
                      {v.client_first_name || v.client_name?.split(' ')[0] || '—'}
                    </td>
                    <td className={`px-4 py-3 ${ch('client_last_name') || 'text-slate-600'}`}>
                      {v.client_last_name ||
                        (v.client_name?.includes(' ')
                          ? v.client_name.split(' ').slice(1).join(' ')
                          : '—')}
                    </td>
                    <td
                      className={`max-w-[14rem] truncate px-4 py-3 ${ch('address') || 'text-slate-600'}`}
                      title={v.address || ''}
                    >
                      {v.address || '—'}
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap ${ch('postal_code') || 'text-slate-600'}`}>
                      {v.postal_code || '—'}
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap ${ch('visit_date') || 'text-slate-600'}`}>
                      {fmtDate(v.visit_date)}
                    </td>
                    <td className={`px-4 py-3 ${ch('week_label') || 'text-slate-600'}`}>
                      {v.week_label || '—'}
                    </td>
                    <td className={`px-4 py-3 ${timeConflictCell(v, ch('start_time'))}`}>
                      {fmtTime(v.start_time)}
                    </td>
                    <td className={`px-4 py-3 ${timeConflictCell(v, ch('end_time'))}`}>
                      {fmtTime(v.end_time)}
                    </td>
                    <td className={`px-4 py-3 text-right ${ch('minutes') || 'text-slate-600'}`}>
                      {v.minutes != null ? Number(v.minutes) : '—'}
                    </td>
                    <td className={`px-4 py-3 text-right font-medium ${ch('hours') || 'text-slate-700'}`}>
                      {v.hours != null ? Number(v.hours).toFixed(2) : '—'}
                    </td>
                    {showActions && (
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {canUpdate && (
                            <button
                              onClick={() => openEdit(v)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                              title="Edit date / time"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {canUpdate && v.status !== 'completed' && (
                            <button
                              onClick={() => mark(v.id, 'completed')}
                              disabled={savingId === v.id}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-green-50 hover:text-green-600 disabled:opacity-50"
                              title="Mark completed"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                          )}
                          {canUpdate && v.status !== 'absent' && (
                            <button
                              onClick={() => mark(v.id, 'absent')}
                              disabled={savingId === v.id}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Mark absent"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          )}
                          {canUpdate && v.status !== 'scheduled' && (
                            <button
                              onClick={() => mark(v.id, 'scheduled')}
                              disabled={savingId === v.id}
                              className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
                              title="Reset to scheduled"
                            >
                              Reset
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => deleteOne(v)}
                              disabled={savingId === v.id}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Delete visit"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span>
          {data.total.toLocaleString()} visit{data.total === 1 ? '' : 's'}
          {data.totalHours
            ? ` · ${Number(data.totalHours).toLocaleString(undefined, { maximumFractionDigits: 2 })} hours`
            : ''}
          {showingAll ? ` · showing all ${data.rows.length.toLocaleString()}` : ''}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span className="whitespace-nowrap">Rows:</span>
            <select
              value={pageSizeChoice}
              onChange={(e) => setPageSizeChoice(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          {!showingAll && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <span className="whitespace-nowrap">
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
            </>
          )}
        </div>
      </div>

      {/* Assign visit modal */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign a visit"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={handleAssign}>
              Assign visit
            </Button>
          </>
        }
      >
        <form onSubmit={handleAssign} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          <div className="w-full">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Carer</label>
            <select
              value={form.employee_id}
              onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Select a carer…</option>
              {carers.map((c) => (
                <option key={c.employee_id} value={c.employee_id}>
                  {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Client</label>
            <select
              value={form.client_id}
              onChange={(e) => setForm((f) => ({ ...f, client_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Select a client…</option>
              {clients.map((c) => (
                <option key={c.client_id} value={c.client_id}>
                  {clientLabel(c)}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Visit date"
            type="date"
            value={form.visit_date}
            onChange={(e) => setForm((f) => ({ ...f, visit_date: e.target.value }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Start time"
              type="time"
              value={form.start_time}
              onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))}
            />
            <Input
              label="End time"
              type="time"
              value={form.end_time}
              onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))}
            />
          </div>
          {(computedHours != null || computedAmount != null) && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
              {computedHours != null && (
                <span>
                  Duration:{' '}
                  <span className="font-medium text-slate-800">{computedHours} h</span>
                </span>
              )}
              {computedAmount != null && (
                <span className="ml-3">
                  Est. pay:{' '}
                  <span className="font-medium text-slate-800">£{computedAmount}</span>
                  <span className="text-slate-400"> (@ £{carerRate}/h)</span>
                </span>
              )}
            </div>
          )}
        </form>
      </Modal>

      {/* Edit visit modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit visit"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button loading={editSaving} onClick={handleEdit}>
              Save changes
            </Button>
          </>
        }
      >
        <form onSubmit={handleEdit} className="space-y-4">
          {editError && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {editError}
            </div>
          )}
          <p className="text-xs text-slate-500">
            Changes here update the same visit the carer sees on their My Visits
            dashboard.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Date"
              type="date"
              value={editForm.visit_date}
              onChange={(e) => setEditForm((f) => ({ ...f, visit_date: e.target.value }))}
            />
            <Input
              label="Period"
              placeholder="e.g. Week 04"
              value={editForm.week_label}
              onChange={(e) => setEditForm((f) => ({ ...f, week_label: e.target.value }))}
            />
            <Input
              label="Start"
              type="time"
              value={editForm.start_time}
              onChange={(e) => setEditForm((f) => ({ ...f, start_time: e.target.value }))}
            />
            <Input
              label="End"
              type="time"
              value={editForm.end_time}
              onChange={(e) => setEditForm((f) => ({ ...f, end_time: e.target.value }))}
            />
            <Input
              label="Minutes"
              type="number"
              step="1"
              min="0"
              placeholder="e.g. 30"
              value={editForm.minutes}
              onChange={(e) => setEditForm((f) => ({ ...f, minutes: e.target.value }))}
            />
            <Input
              label="Call Time/HR"
              type="number"
              step="0.01"
              min="0"
              placeholder="Hours"
              value={editForm.hours}
              onChange={(e) => setEditForm((f) => ({ ...f, hours: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
