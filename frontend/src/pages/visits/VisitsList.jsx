import { useEffect, useState, useCallback } from 'react';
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
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import api from '../../api/axios';
import { usePermission } from '../../hooks/usePermission';

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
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

const STATUS = {
  scheduled: { label: 'Scheduled', variant: 'warning' },
  completed: { label: 'Completed', variant: 'success' },
  absent: { label: 'Absent', variant: 'danger' },
  cancelled: { label: 'Cancelled', variant: 'default' },
};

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
  start_time: '',
  end_time: '',
};

export default function VisitsList() {
  const { hasPermission } = usePermission();
  const canCreate = hasPermission('visits', 'create');
  const canUpdate = hasPermission('visits', 'update');
  const canDelete = hasPermission('visits', 'delete');

  const [stats, setStats] = useState(null);
  const [data, setData] = useState({ rows: [], total: 0, totalPages: 1, totalHours: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [carerFilter, setCarerFilter] = useState(''); // '' all, '__none__' unassigned, else employee_id
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const pageSize = 50;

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
      employeeId:
        carerFilter && carerFilter !== '__none__' ? carerFilter : undefined,
      unassigned: carerFilter === '__none__' ? 1 : undefined,
    }),
    [search, from, to, status, carerFilter]
  );

  const hasActiveFilter = !!(search || from || to || status || carerFilter);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: res } = await api.get('/visits', {
        params: { ...filterParams(), page, pageSize },
      });
      setData(res?.data ?? res);
      setSelected(new Set()); // selection is per-result-set
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load visits.');
    } finally {
      setLoading(false);
    }
  }, [filterParams, page]);

  useEffect(() => {
    load();
  }, [load]);

  const loadStats = useCallback(() => {
    api
      .get('/visits/stats')
      .then(({ data: res }) => setStats(res?.data ?? res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Reset to page 1 whenever filters change.
  useEffect(() => {
    setPage(1);
  }, [search, from, to, status, carerFilter]);

  // Load carers up-front for the filter dropdown.
  useEffect(() => {
    api
      .get('/employees')
      .then(({ data }) => {
        const emp = data?.data ?? data ?? [];
        setCarers(Array.isArray(emp) ? emp : emp.rows ?? []);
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
        setCarers(Array.isArray(emp) ? emp : emp.rows ?? []);
        setClients(cliRes?.data ?? cliRes ?? []);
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
        carer_name: carer
          ? `${carer.first_name ?? ''} ${carer.last_name ?? ''}`.trim()
          : undefined,
        client_id: form.client_id || undefined,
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
      start_time: fmtTime(v.start_time) === '—' ? '' : fmtTime(v.start_time),
      end_time: fmtTime(v.end_time) === '—' ? '' : fmtTime(v.end_time),
    });
    setEditError('');
    setEditOpen(true);
    if (clients.length === 0) {
      try {
        const { data: cliRes } = await api.get('/clients');
        setClients(cliRes?.data ?? cliRes ?? []);
      } catch {
        /* dropdown optional */
      }
    }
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
      const client = clients.find((c) => c.client_id === editForm.client_id);
      const { data: res } = await api.put(`/visits/${editId}`, {
        client_id: editForm.client_id || '',
        client_name: client
          ? `${client.first_name ?? ''} ${client.last_name ?? ''}`.trim()
          : '',
        visit_date: editForm.visit_date,
        start_time: editForm.start_time || '',
        end_time: editForm.end_time || '',
      });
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
  const colSpan = (showActions ? 8 : 7) + (canDelete ? 1 : 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Care Visits</h1>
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

      <div className="flex flex-wrap items-end gap-3">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search carer or client..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Carer</label>
          <select
            value={carerFilter}
            onChange={(e) => setCarerFilter(e.target.value)}
            className="max-w-[12rem] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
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
          <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="">All</option>
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="absent">Absent</option>
            <option value="cancelled">Cancelled</option>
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
        {hasActiveFilter && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch('');
              setFrom('');
              setTo('');
              setStatus('');
              setCarerFilter('');
            }}
          >
            Clear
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

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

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

      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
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
              <th className="px-4 py-3">Carer</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Start</th>
              <th className="px-4 py-3">End</th>
              <th className="px-4 py-3 text-right">Hours</th>
              <th className="px-4 py-3">Status</th>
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
                  No visits found. Assign a visit or import a rota to get started.
                </td>
              </tr>
            ) : (
              data.rows.map((v) => {
                const s = STATUS[v.status] || STATUS.scheduled;
                return (
                  <tr
                    key={v.id}
                    className={selected.has(v.id) ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}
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
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {v.carer_name || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{v.client_name || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtDate(v.visit_date)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtTime(v.start_time)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtTime(v.end_time)}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-700">
                      {v.hours != null ? Number(v.hours).toFixed(2) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={s.variant}>{s.label}</Badge>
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

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          {data.total.toLocaleString()} visit{data.total === 1 ? '' : 's'}
          {data.totalHours
            ? ` · ${Number(data.totalHours).toLocaleString(undefined, { maximumFractionDigits: 2 })} hours`
            : ''}
        </span>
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
                  {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()}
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
          <div className="grid grid-cols-2 gap-3">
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
          <div className="w-full">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Client</label>
            <select
              value={editForm.client_id}
              onChange={(e) => setEditForm((f) => ({ ...f, client_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">No client</option>
              {clients.map((c) => (
                <option key={c.client_id} value={c.client_id}>
                  {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Visit date"
            type="date"
            value={editForm.visit_date}
            onChange={(e) => setEditForm((f) => ({ ...f, visit_date: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Start time"
              type="time"
              value={editForm.start_time}
              onChange={(e) => setEditForm((f) => ({ ...f, start_time: e.target.value }))}
            />
            <Input
              label="End time"
              type="time"
              value={editForm.end_time}
              onChange={(e) => setEditForm((f) => ({ ...f, end_time: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
