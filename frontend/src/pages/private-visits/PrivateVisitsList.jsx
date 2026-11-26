import { useCallback, useEffect, useState } from 'react';
import { Loader2, Pencil, Search, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import PermissionGate from '../../components/PermissionGate';
import { usePermission } from '../../hooks/usePermission';
import api from '../../api/axios';
import { sortByName } from '../../utils/sortByName';

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtTime(t) {
  if (!t) return '—';
  return String(t).slice(0, 5);
}

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const EMPTY_EDIT = {
  sheet_client_id: '',
  carer_first_name: '',
  carer_last_name: '',
  client_first_name: '',
  client_last_name: '',
  visit_date: '',
  planned_start_time: '',
  planned_end_time: '',
  actual_start_time: '',
  actual_end_time: '',
  minutes: '',
  hours: '',
  confirmed: false,
  cancelled: false,
};

export default function PrivateVisitsList() {
  const { hasPermission } = usePermission();
  const canUpdate = hasPermission('visits', 'update');
  const canDelete = hasPermission('visits', 'delete');

  const [data, setData] = useState({
    rows: [],
    total: 0,
    totalPages: 1,
    totalHours: 0,
    totalMinutes: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [clients, setClients] = useState([]);
  const [clientFilter, setClientFilter] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_EDIT);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => setSearch(searchDraft.trim()), 350);
    return () => clearTimeout(id);
  }, [searchDraft]);

  const filterBody = useCallback(
    () => ({
      search: search || undefined,
      from: from || undefined,
      to: to || undefined,
      privateClientId: clientFilter || undefined,
    }),
    [search, from, to, clientFilter]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: res } = await api.get('/private-visits', {
        params: {
          ...filterBody(),
          page,
          pageSize,
        },
      });
      setData(res?.data ?? res);
      setSelected(new Set());
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load PC Invoice Data.');
    } finally {
      setLoading(false);
    }
  }, [filterBody, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, from, to, clientFilter, pageSize]);

  useEffect(() => {
    api
      .get('/private-clients')
      .then(({ data }) => setClients(sortByName(data?.data ?? data ?? [])))
      .catch(() => {});
  }, []);

  const rows = data.rows || [];
  const hasActiveFilter = !!(search || from || to || clientFilter);
  const totalMinutes =
    data.totalMinutes != null && data.totalMinutes !== ''
      ? Number(data.totalMinutes)
      : Math.round(Number(data.totalHours || 0) * 60);
  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  function toggleSelectAllOnPage(checked) {
    if (checked) setSelected(new Set(rows.map((r) => r.id)));
    else setSelected(new Set());
  }

  async function selectAllMatching() {
    try {
      const { data: res } = await api.get('/private-visits', {
        params: { ...filterBody(), page: 1, pageSize: 'all' },
      });
      const all = res?.data?.rows ?? res?.rows ?? [];
      setSelected(new Set(all.map((r) => r.id)));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to select all visits.');
    }
  }

  async function deleteSelected() {
    if (!selected.size) return;
    if (!window.confirm(`Delete ${selected.size} selected PC Invoice Data visit(s)?`)) return;
    setBulkDeleting(true);
    setError('');
    try {
      await api.post('/private-visits/bulk-delete', { ids: [...selected] });
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete visits.');
    } finally {
      setBulkDeleting(false);
    }
  }

  async function deleteOne(id) {
    if (!window.confirm('Delete this PC Invoice Data visit?')) return;
    setDeletingId(id);
    setError('');
    try {
      await api.delete(`/private-visits/${id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete visit.');
    } finally {
      setDeletingId(null);
    }
  }

  function openEdit(v) {
    setEditId(v.id);
    setEditForm({
      sheet_client_id: v.sheet_client_id || '',
      carer_first_name: v.carer_first_name || '',
      carer_last_name: v.carer_last_name || '',
      client_first_name: v.client_first_name || '',
      client_last_name: v.client_last_name === '-' ? '' : v.client_last_name || '',
      visit_date: toDateInput(v.visit_date),
      planned_start_time: fmtTime(v.planned_start_time) === '—' ? '' : fmtTime(v.planned_start_time),
      planned_end_time: fmtTime(v.planned_end_time) === '—' ? '' : fmtTime(v.planned_end_time),
      actual_start_time: fmtTime(v.actual_start_time) === '—' ? '' : fmtTime(v.actual_start_time),
      actual_end_time: fmtTime(v.actual_end_time) === '—' ? '' : fmtTime(v.actual_end_time),
      minutes: v.minutes != null ? String(v.minutes) : '',
      hours: v.hours != null ? String(v.hours) : '',
      confirmed: Boolean(v.confirmed),
      cancelled: Boolean(v.cancelled),
    });
    setEditError('');
    setEditOpen(true);
  }

  async function saveEdit(e) {
    e?.preventDefault();
    if (!editForm.visit_date) {
      setEditError('Date is required.');
      return;
    }
    setEditSaving(true);
    setEditError('');
    try {
      const { data: res } = await api.put(`/private-visits/${editId}`, {
        ...editForm,
        minutes: editForm.minutes === '' ? null : Number(editForm.minutes),
        hours: editForm.hours === '' ? null : Number(editForm.hours),
        confirmed: editForm.confirmed,
        cancelled: editForm.cancelled,
      });
      const updated = res?.data ?? res;
      setData((prev) => ({
        ...prev,
        rows: prev.rows.map((r) => (r.id === editId ? { ...r, ...updated } : r)),
      }));
      setEditOpen(false);
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to save visit.');
    } finally {
      setEditSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">PC Invoice Data</h1>
          <p className="text-sm text-slate-500">
            Private client care visits only. Import via Import Sheets → PC Invoice Data. Used for P
            Invoices.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:min-w-[22rem]">
          <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5 shadow-card text-center">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Visits</p>
            <p className="text-xl font-semibold tabular-nums text-slate-800 sm:text-2xl">
              {Number(data.total || 0).toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5 shadow-card text-center">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Hours</p>
            <p className="text-xl font-semibold tabular-nums text-slate-800 sm:text-2xl">
              {Number(data.totalHours || 0).toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5 shadow-card text-center">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Minutes</p>
            <p className="text-xl font-semibold tabular-nums text-slate-800 sm:text-2xl">
              {Number(totalMinutes || 0).toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search carer / client / Client ID…"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            className="pl-9"
          />
        </div>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All private clients</option>
          {clients.map((c) => (
            <option key={c.private_client_id} value={c.private_client_id}>
              {c.client_short_name ||
                `${c.first_name || ''} ${c.last_name === '-' ? '' : c.last_name || ''}`.trim()}{' '}
              ({c.private_client_id})
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
        >
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
          <option value={250}>250 / page</option>
          <option value={500}>500 / page</option>
          <option value={10000}>Show all</option>
        </select>

        {canDelete && rows.length > 0 && (
          <Button variant="secondary" size="sm" onClick={selectAllMatching}>
            Select all ({data.total})
          </Button>
        )}
        {canDelete && selected.size > 0 && (
          <Button variant="danger" size="sm" loading={bulkDeleting} onClick={deleteSelected}>
            <Trash2 className="h-4 w-4" /> Delete selected ({selected.size})
          </Button>
        )}
        {hasActiveFilter && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSearchDraft('');
              setSearch('');
              setFrom('');
              setTo('');
              setClientFilter('');
            }}
          >
            Clear filters
          </Button>
        )}
        {selected.size > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
            Clear selection
          </Button>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50 text-left font-semibold text-slate-600">
            <tr>
              {canDelete && (
                <th className="px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all on page"
                    checked={allOnPageSelected}
                    onChange={(e) => toggleSelectAllOnPage(e.target.checked)}
                    disabled={rows.length === 0}
                  />
                </th>
              )}
              <th className="px-3 py-3 whitespace-nowrap">Client ID</th>
              <th className="px-3 py-3 whitespace-nowrap">Carer forename</th>
              <th className="px-3 py-3 whitespace-nowrap">Carer surname</th>
              <th className="px-3 py-3 whitespace-nowrap">Client forename</th>
              <th className="px-3 py-3 whitespace-nowrap">Client surname</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3 whitespace-nowrap">Planned start time</th>
              <th className="px-3 py-3 whitespace-nowrap">Planned end time</th>
              <th className="px-3 py-3 whitespace-nowrap">Actual start time</th>
              <th className="px-3 py-3 whitespace-nowrap">Actual end time</th>
              <th className="px-3 py-3 text-right">Minutes</th>
              <th className="px-3 py-3 text-right">Hour</th>
              <th className="px-3 py-3">Confirmed</th>
              <th className="px-3 py-3">Cancelled</th>
              {(canUpdate || canDelete) && (
                <th className="px-3 py-3 text-right">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={16} className="px-4 py-10 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={16} className="px-4 py-10 text-center text-slate-400">
                  No PC Invoice Data visits. Import a sheet via Import Sheets → PC Invoice Data.
                </td>
              </tr>
            ) : (
              rows.map((v) => (
                <tr
                  key={v.id}
                  className={selected.has(v.id) ? 'bg-indigo-50/50' : 'hover:bg-slate-50'}
                >
                  {canDelete && (
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selected.has(v.id)}
                        onChange={() => {
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(v.id)) next.delete(v.id);
                            else next.add(v.id);
                            return next;
                          });
                        }}
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                    {v.sheet_client_id || v.private_client_id || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{v.carer_first_name || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{v.carer_last_name || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{v.client_first_name || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {v.client_last_name === '-' ? '—' : v.client_last_name || '—'}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDate(v.visit_date)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtTime(v.planned_start_time)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtTime(v.planned_end_time)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtTime(v.actual_start_time)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtTime(v.actual_end_time)}</td>
                  <td className="px-3 py-2 text-right">{v.minutes ?? '—'}</td>
                  <td className="px-3 py-2 text-right">
                    {v.hours != null ? Number(v.hours).toFixed(2) : '—'}
                  </td>
                  <td className="px-3 py-2">{v.confirmed ? 'Yes' : 'No'}</td>
                  <td className="px-3 py-2">{v.cancelled ? 'Yes' : 'No'}</td>
                  {(canUpdate || canDelete) && (
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <PermissionGate module="visits" action="update">
                          <button
                            type="button"
                            onClick={() => openEdit(v)}
                            className="rounded p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </PermissionGate>
                        <PermissionGate module="visits" action="delete">
                          <button
                            type="button"
                            onClick={() => deleteOne(v.id)}
                            disabled={deletingId === v.id}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </PermissionGate>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data.totalPages > 1 && pageSize < 10000 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Prev
          </Button>
          <span className="text-slate-500">
            Page {page} / {data.totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit PC Invoice Data visit"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button loading={editSaving} onClick={saveEdit}>
              Save changes
            </Button>
          </>
        }
      >
        <form onSubmit={saveEdit} className="grid gap-3 sm:grid-cols-2">
          {editError && (
            <div className="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {editError}
            </div>
          )}
          <Input
            label="Client ID"
            value={editForm.sheet_client_id}
            onChange={(e) => setEditForm((f) => ({ ...f, sheet_client_id: e.target.value }))}
          />
          <Input
            label="Date"
            type="date"
            required
            value={editForm.visit_date}
            onChange={(e) => setEditForm((f) => ({ ...f, visit_date: e.target.value }))}
          />
          <Input
            label="Carer forename"
            value={editForm.carer_first_name}
            onChange={(e) => setEditForm((f) => ({ ...f, carer_first_name: e.target.value }))}
          />
          <Input
            label="Carer surname"
            value={editForm.carer_last_name}
            onChange={(e) => setEditForm((f) => ({ ...f, carer_last_name: e.target.value }))}
          />
          <Input
            label="Client forename"
            value={editForm.client_first_name}
            onChange={(e) => setEditForm((f) => ({ ...f, client_first_name: e.target.value }))}
          />
          <Input
            label="Client surname"
            value={editForm.client_last_name}
            onChange={(e) => setEditForm((f) => ({ ...f, client_last_name: e.target.value }))}
          />
          <Input
            label="Planned start time"
            type="time"
            value={editForm.planned_start_time}
            onChange={(e) => setEditForm((f) => ({ ...f, planned_start_time: e.target.value }))}
          />
          <Input
            label="Planned end time"
            type="time"
            value={editForm.planned_end_time}
            onChange={(e) => setEditForm((f) => ({ ...f, planned_end_time: e.target.value }))}
          />
          <Input
            label="Actual start time"
            type="time"
            value={editForm.actual_start_time}
            onChange={(e) => setEditForm((f) => ({ ...f, actual_start_time: e.target.value }))}
          />
          <Input
            label="Actual end time"
            type="time"
            value={editForm.actual_end_time}
            onChange={(e) => setEditForm((f) => ({ ...f, actual_end_time: e.target.value }))}
          />
          <Input
            label="Minutes"
            type="number"
            value={editForm.minutes}
            onChange={(e) => setEditForm((f) => ({ ...f, minutes: e.target.value }))}
          />
          <Input
            label="Hour"
            type="number"
            step="0.01"
            value={editForm.hours}
            onChange={(e) => setEditForm((f) => ({ ...f, hours: e.target.value }))}
          />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={editForm.confirmed}
              onChange={(e) => setEditForm((f) => ({ ...f, confirmed: e.target.checked }))}
            />
            Confirmed
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={editForm.cancelled}
              onChange={(e) => setEditForm((f) => ({ ...f, cancelled: e.target.checked }))}
            />
            Cancelled
          </label>
        </form>
      </Modal>
    </div>
  );
}
