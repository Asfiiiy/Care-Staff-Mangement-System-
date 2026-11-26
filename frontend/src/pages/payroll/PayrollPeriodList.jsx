import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import PermissionGate from '../../components/PermissionGate';
import { usePermission } from '../../hooks/usePermission';
import api from '../../api/axios';

const money = (n) =>
  n == null || n === ''
    ? '—'
    : `£${Number(n).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

const COLS = [
  { key: 'employee_id', label: 'Employee ID' },
  { key: 'employee_name', label: 'Employee' },
  { key: 'tax_code', label: 'Tax Code' },
  { key: 'total_payments', label: 'Total Payments', money: true },
  { key: 'basic_pay', label: 'Basic Pay', money: true },
  { key: 'total_hourly_pay', label: 'Total Hourly Pay', money: true },
  { key: 'total_hours', label: 'Total Hours' },
  { key: 'total_additions', label: 'Total Additions', money: true },
  { key: 'total_employee_pension', label: 'Total Employee Pension', money: true },
  { key: 'employee_nic', label: 'Employee NIC', money: true },
  { key: 'tax_deducted', label: 'Tax Deducted', money: true },
  { key: 'net_pay', label: 'Net Pay', money: true },
  { key: 'employer_nic', label: 'Employer NIC', money: true },
  { key: 'total_employer_pension', label: 'Total Employer Pension', money: true },
  { key: 'pay_date', label: 'Date', date: true },
  { key: 'week', label: 'Week' },
];

const EMPTY_FORM = {
  employee_id: '',
  employee_name: '',
  tax_code: '',
  total_payments: '',
  basic_pay: '',
  total_hourly_pay: '',
  total_hours: '',
  total_additions: '',
  total_employee_pension: '',
  employee_nic: '',
  tax_deducted: '',
  net_pay: '',
  employer_nic: '',
  total_employer_pension: '',
  pay_date: '',
  week: '',
  import_id: '',
};

const EMPTY = {
  rows: [],
  total: 0,
  page: 1,
  pageSize: 50,
  totalPages: 1,
  totalHours: 0,
  totalNet: 0,
};

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    const s = String(value);
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function rowToForm(row) {
  return {
    employee_id: row.employee_id ?? '',
    employee_name: row.employee_name ?? '',
    tax_code: row.tax_code ?? '',
    total_payments: row.total_payments ?? '',
    basic_pay: row.basic_pay ?? '',
    total_hourly_pay: row.total_hourly_pay ?? '',
    total_hours: row.total_hours ?? '',
    total_additions: row.total_additions ?? '',
    total_employee_pension: row.total_employee_pension ?? '',
    employee_nic: row.employee_nic ?? '',
    tax_deducted: row.tax_deducted ?? '',
    net_pay: row.net_pay ?? '',
    employer_nic: row.employer_nic ?? '',
    total_employer_pension: row.total_employer_pension ?? '',
    pay_date: toDateInput(row.pay_date),
    week: row.week ?? '',
    import_id: row.import_id ?? '',
  };
}

function formToPayload(form) {
  const numOrNull = (v) => (v === '' || v == null ? null : v);
  return {
    employee_id: String(form.employee_id || '').trim(),
    employee_name: String(form.employee_name || '').trim() || null,
    tax_code: String(form.tax_code || '').trim() || null,
    total_payments: numOrNull(form.total_payments),
    basic_pay: numOrNull(form.basic_pay),
    total_hourly_pay: numOrNull(form.total_hourly_pay),
    total_hours: numOrNull(form.total_hours),
    total_additions: numOrNull(form.total_additions),
    total_employee_pension: numOrNull(form.total_employee_pension),
    employee_nic: numOrNull(form.employee_nic),
    tax_deducted: numOrNull(form.tax_deducted),
    net_pay: numOrNull(form.net_pay),
    employer_nic: numOrNull(form.employer_nic),
    total_employer_pension: numOrNull(form.total_employer_pension),
    pay_date: form.pay_date || null,
    week: String(form.week || '').trim() || null,
    import_id: form.import_id === '' || form.import_id == null ? null : form.import_id,
  };
}

export default function PayrollPeriodList() {
  const { hasPermission } = usePermission();
  const canUpdate = hasPermission('payroll', 'update');
  const canCreate = hasPermission('payroll', 'create');
  const [search, setSearch] = useState('');
  const [importId, setImportId] = useState('');
  const [imports, setImports] = useState([]);
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const pageSize = 50;
  const isEdit = Boolean(editingRow?.id);

  useEffect(() => {
    loadImports();
  }, []);

  async function loadImports() {
    try {
      const { data: res } = await api.get('/payroll-period/imports');
      setImports(res?.data ?? res ?? []);
    } catch {
      setImports([]);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: res } = await api.get('/payroll-period', {
        params: {
          search: search || undefined,
          importId: importId || undefined,
          page,
          pageSize,
        },
      });
      const payload = res?.data ?? res;
      setData({
        rows: payload?.rows ?? [],
        total: payload?.total ?? 0,
        page: payload?.page ?? 1,
        pageSize: payload?.pageSize ?? pageSize,
        totalPages: payload?.totalPages ?? 1,
        totalHours: payload?.totalHours ?? 0,
        totalNet: payload?.totalNet ?? 0,
      });
      setSelected(new Set());
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Payroll Period.');
    } finally {
      setLoading(false);
    }
  }, [search, importId, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, importId]);

  async function deleteSelected() {
    if (!selected.size) return;
    if (!window.confirm(`Delete ${selected.size} selected row(s)?`)) return;
    try {
      await api.post('/payroll-period/bulk-delete', { ids: [...selected] });
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete.');
    }
  }

  function openAdd() {
    setError('');
    setFormError('');
    setEditingRow(null);
    loadImports();
    setForm({
      ...EMPTY_FORM,
      import_id: importId || (imports[0] ? String(imports[0].id) : ''),
    });
    setModalOpen(true);
  }

  function openEdit(row) {
    setError('');
    setFormError('');
    setEditingRow(row);
    loadImports();
    setForm(rowToForm(row));
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setEditingRow(null);
    setForm(EMPTY_FORM);
    setFormError('');
  }

  function setField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function saveForm() {
    const payload = formToPayload(form);
    if (!payload.employee_id) {
      setFormError('Employee ID is required.');
      return;
    }
    if (!isEdit && !payload.import_id) {
      setFormError('Select the imported sheet to add this row into.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (isEdit) {
        await api.put(`/payroll-period/${editingRow.id}`, payload);
      } else {
        await api.post('/payroll-period', payload);
        // Show the sheet this row was added to.
        if (payload.import_id) {
          setImportId(String(payload.import_id));
          setPage(1);
        }
      }
      closeModal();
      await loadImports();
      await load();
    } catch (err) {
      setFormError(
        err.response?.data?.message ||
          (isEdit ? 'Failed to update row.' : 'Failed to add row.')
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteRow(id) {
    if (!window.confirm('Delete this Payroll Period row?')) return;
    try {
      await api.delete(`/payroll-period/${id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete.');
    }
  }

  const allOnPageSelected =
    data.rows.length > 0 && data.rows.every((r) => selected.has(r.id));

  function toggleAllPage() {
    if (allOnPageSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(data.rows.map((r) => r.id)));
    }
  }

  function cellValue(row, col) {
    const v = row[col.key];
    if (col.money) return money(v);
    if (col.date) {
      if (!v) return '—';
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) return String(v).slice(0, 10);
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    if (col.key === 'total_hours') {
      return v != null ? Number(v).toFixed(2) : '—';
    }
    return v != null && v !== '' ? v : '—';
  }

  const textFields = [
    ['employee_id', 'Employee ID *'],
    ['employee_name', 'Employee'],
    ['tax_code', 'Tax Code'],
    ['week', 'Week'],
  ];
  const numberFields = [
    ['total_payments', 'Total Payments'],
    ['basic_pay', 'Basic Pay'],
    ['total_hourly_pay', 'Total Hourly Pay'],
    ['total_hours', 'Total Hours'],
    ['total_additions', 'Total Additions'],
    ['total_employee_pension', 'Total Employee Pension'],
    ['employee_nic', 'Employee NIC'],
    ['tax_deducted', 'Tax Deducted'],
    ['net_pay', 'Net Pay'],
    ['employer_nic', 'Employer NIC'],
    ['total_employer_pension', 'Total Employer Pension'],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Payroll Period</h1>
          <p className="text-sm text-slate-500">
            Imported payroll sheet data. Edit any column, or add a new row. Then use Generate
            payroll from the Payroll tab.
          </p>
        </div>
        <PermissionGate module="payroll" action="create">
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" />
            Add row
          </Button>
        </PermissionGate>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-sm text-slate-500">Rows</p>
          <p className="text-2xl font-semibold text-slate-800">{data.total.toLocaleString()}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-slate-500">Total Hours</p>
          <p className="text-2xl font-semibold text-slate-800">
            {Number(data.totalHours || 0).toFixed(2)}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-slate-500">Total Net Pay</p>
          <p className="text-2xl font-semibold text-slate-800">{money(data.totalNet)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1">
          <Input
            label="Search"
            placeholder="Employee ID, name, tax code…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">
            Imported sheet
          </label>
          <select
            value={importId}
            onChange={(e) => setImportId(e.target.value)}
            className="min-w-[16rem] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="">All imported sheets</option>
            {imports.map((imp) => (
              <option key={imp.id} value={imp.id}>
                {imp.original_filename} · #{imp.id} ({imp.row_count} rows)
              </option>
            ))}
          </select>
        </div>
        <PermissionGate module="payroll" action="delete">
          <Button variant="secondary" disabled={!selected.size} onClick={deleteSelected}>
            <Trash2 className="h-4 w-4" />
            Delete selected
          </Button>
        </PermissionGate>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50">
            <tr className="text-left font-semibold text-slate-600">
              <th className="px-3 py-3">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={toggleAllPage}
                  aria-label="Select all on page"
                />
              </th>
              {COLS.map((c) => (
                <th key={c.key} className="whitespace-nowrap px-3 py-3">
                  {c.label}
                </th>
              ))}
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={COLS.length + 2} className="px-4 py-12 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : data.rows.length === 0 ? (
              <tr>
                <td colSpan={COLS.length + 2} className="px-4 py-12 text-center text-slate-400">
                  No Payroll Period data yet. Import a sheet or click Add row.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected.has(r.id)}
                      onChange={() => {
                        const next = new Set(selected);
                        if (next.has(r.id)) next.delete(r.id);
                        else next.add(r.id);
                        setSelected(next);
                      }}
                    />
                  </td>
                  {COLS.map((c) => (
                    <td
                      key={c.key}
                      className={`whitespace-nowrap px-3 py-2.5 text-slate-600 ${
                        c.money || c.key === 'total_hours' ? 'text-right' : ''
                      } ${c.key === 'net_pay' ? 'font-medium text-slate-800' : ''}`}
                    >
                      {cellValue(r, c)}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center justify-end gap-0.5">
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                          title="Edit row"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      <PermissionGate module="payroll" action="delete">
                        <button
                          type="button"
                          onClick={() => deleteRow(r.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </PermissionGate>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-slate-500">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(p - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" /> Prev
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
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={isEdit ? 'Edit Payroll Period row' : 'Add Payroll Period row'}
        size="xl"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={closeModal} disabled={saving}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
            <Button type="button" onClick={saveForm} loading={saving}>
              <Check className="h-4 w-4" />
              {isEdit ? 'Save changes' : 'Add row'}
            </Button>
          </>
        }
      >
        {formError && (
          <div className="mb-4 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
            {formError}
          </div>
        )}

        {/* Select which imported sheet this row belongs to */}
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            {isEdit ? 'Imported sheet' : 'Imported sheet *'}
          </label>
          <select
            value={form.import_id ?? ''}
            onChange={(e) => setField('import_id', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="">
              {imports.length ? 'Select imported sheet…' : 'No imported sheets yet'}
            </option>
            {imports.map((imp) => (
              <option key={imp.id} value={imp.id}>
                {imp.original_filename} · #{imp.id} ({Number(imp.row_count) || 0} rows)
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-slate-500">
            {isEdit
              ? 'Change which imported sheet this row belongs to.'
              : 'Choose the sheet you imported — the new row will be added into that sheet’s data.'}
          </p>
          {!imports.length && (
            <p className="mt-1 text-xs text-amber-700">
              Import a Payroll Period sheet first via Import Sheets → Payroll Period.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {textFields.map(([key, label]) => (
            <Input
              key={key}
              label={label}
              value={form[key]}
              onChange={(e) => setField(key, e.target.value)}
            />
          ))}
          <Input
            label="Date"
            type="date"
            value={form.pay_date}
            onChange={(e) => setField('pay_date', e.target.value)}
          />
          {numberFields.map(([key, label]) => (
            <Input
              key={key}
              label={label}
              type="number"
              step="0.01"
              value={form[key]}
              onChange={(e) => setField(key, e.target.value)}
            />
          ))}
        </div>
      </Modal>
    </div>
  );
}
