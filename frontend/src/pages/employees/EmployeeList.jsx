import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Search, Upload } from 'lucide-react';
import Table from '../../components/ui/Table';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';
import { sortByName } from '../../utils/sortByName';

export default function EmployeeList() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [attendanceBusy, setAttendanceBusy] = useState('');
  const [utrBusy, setUtrBusy] = useState('');

  async function toggleAttendance(employee) {
    const id = employee.employee_id;
    const next = !employee.attendance_enabled;
    setAttendanceBusy(id);
    setError('');
    try {
      await api.patch(`/employees/${encodeURIComponent(id)}/attendance`, { enabled: next });
      setEmployees((prev) =>
        prev.map((e) => (e.employee_id === id ? { ...e, attendance_enabled: next ? 1 : 0 } : e))
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update attendance setting.');
    } finally {
      setAttendanceBusy('');
    }
  }

  async function toggleUtr(employee) {
    const id = employee.employee_id;
    const next = !employee.utr_enabled;
    setUtrBusy(id);
    setError('');
    try {
      await api.patch(`/employees/${encodeURIComponent(id)}/utr`, { enabled: next });
      setEmployees((prev) =>
        prev.map((e) => (e.employee_id === id ? { ...e, utr_enabled: next ? 1 : 0 } : e))
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update UTR setting.');
    } finally {
      setUtrBusy('');
    }
  }

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/employees');
      setEmployees(sortByName(data?.data ?? data ?? []));
      setSelected(new Set());
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load employees.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setError('');
    try {
      await api.delete(`/employees/${encodeURIComponent(toDelete.employee_id)}`);
      setToDelete(null);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete employee.');
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  async function confirmBulkDelete() {
    setBulkDeleting(true);
    try {
      await api.post('/employees/bulk-delete', { ids: Array.from(selected) });
      setBulkOpen(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete selected employees.');
    } finally {
      setBulkDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return employees;
    const q = search.toLowerCase();
    return employees.filter((e) =>
      [
        e.employee_id,
        e.employee_no,
        e.first_name,
        e.last_name,
        e.ni_number,
        e.ni_table,
        e.address,
        e.user_name,
        e.email,
        e.role,
        e.hourly_rate,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [employees, search]);

  function toggleOne(employeeId) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(employeeId)) next.delete(employeeId);
      else next.add(employeeId);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => {
      const allIds = filtered.map((e) => e.employee_id);
      const allSelected = allIds.length > 0 && allIds.every((id) => prev.has(id));
      return allSelected ? new Set() : new Set(allIds);
    });
  }

  const allSelected =
    filtered.length > 0 && filtered.every((e) => selected.has(e.employee_id));

  const columns = useMemo(
    () => [
      {
        id: 'select',
        enableSorting: false,
        header: () => (
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleAll}
            className="h-4 w-4 cursor-pointer rounded border-slate-300 text-primary focus:ring-primary"
            title="Select all"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={selected.has(row.original.employee_id)}
            onChange={() => toggleOne(row.original.employee_id)}
            className="h-4 w-4 cursor-pointer rounded border-slate-300 text-primary focus:ring-primary"
          />
        ),
      },
      { accessorKey: 'employee_id', header: 'Employee ID' },
      {
        accessorKey: 'employee_no',
        header: 'Employee no',
        cell: ({ getValue }) => getValue() || '—',
      },
      { accessorKey: 'first_name', header: 'Carer Forename' },
      { accessorKey: 'last_name', header: 'Carer Surname' },
      {
        id: 'employee',
        header: 'Employee',
        accessorFn: (row) =>
          [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || '—',
      },
      {
        accessorKey: 'ni_number',
        header: 'National Insurance No.',
        cell: ({ getValue }) => getValue() || '—',
      },
      {
        accessorKey: 'address',
        header: 'Address',
        cell: ({ getValue }) => {
          const v = getValue();
          if (!v) return '—';
          const s = String(v);
          return s.length > 40 ? `${s.slice(0, 40)}…` : s;
        },
      },
      {
        accessorKey: 'ni_table',
        header: 'NI table',
        cell: ({ getValue }) => getValue() || '—',
      },
      {
        id: 'user_name',
        header: 'User Name',
        accessorFn: (row) => row.user_name || row.login_email || row.email || '',
      },
      {
        id: 'password',
        header: 'Password',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.has_login ? (
            row.original.password ? (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                {row.original.password}
              </code>
            ) : (
              <span className="text-slate-500">Set</span>
            )
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        id: 'attendance',
        header: 'Attendance',
        enableSorting: false,
        cell: ({ row }) => {
          const on = !!row.original.attendance_enabled;
          const busy = attendanceBusy === row.original.employee_id;
          return (
            <PermissionGate module="employees" action="update">
              <button
                type="button"
                onClick={() => toggleAttendance(row.original)}
                disabled={busy}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                  on
                    ? 'bg-green-100 text-green-700 hover:bg-green-200'
                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                } disabled:opacity-50`}
                title={on ? 'Remove from attendance tracking' : 'Add to attendance tracking'}
              >
                {busy ? '…' : on ? 'Added' : 'Add'}
              </button>
            </PermissionGate>
          );
        },
      },
      {
        id: 'utr',
        header: 'UTR',
        enableSorting: false,
        cell: ({ row }) => {
          const on = !!row.original.utr_enabled;
          const busy = utrBusy === row.original.employee_id;
          return (
            <PermissionGate module="employees" action="update">
              <button
                type="button"
                onClick={() => toggleUtr(row.original)}
                disabled={busy}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                  on
                    ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                } disabled:opacity-50`}
                title={on ? 'Remove from UTR Remittance Advice' : 'Enable for UTR Remittance Advice'}
              >
                {busy ? '…' : on ? 'Added' : 'Add'}
              </button>
            </PermissionGate>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <PermissionGate module="employees" action="update">
              <button
                type="button"
                onClick={() =>
                  navigate(`/employees/${encodeURIComponent(row.original.employee_id)}/edit`)
                }
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-primary"
                title="Edit"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </PermissionGate>
            <PermissionGate module="employees" action="delete">
              <button
                type="button"
                onClick={() => setToDelete(row.original)}
                className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                title="Delete"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </PermissionGate>
          </div>
        ),
      },
    ],
    [navigate, selected, allSelected, attendanceBusy, utrBusy]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Employees</h1>
          <p className="text-sm text-slate-500">
            Manage staff records. Import sheets with Employee ID, Employee no, Carer Forename /
            Surname, NI, Address, User Name and Password.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PermissionGate module="import" action="create">
            <Button variant="secondary" onClick={() => navigate('/import')}>
              <Upload className="h-4 w-4" />
              Import sheet
            </Button>
          </PermissionGate>
          <PermissionGate module="employees" action="create">
            <Button onClick={() => navigate('/employees/new')}>
              <Plus className="h-4 w-4" />
              Add Employee
            </Button>
          </PermissionGate>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search employees..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        {selected.size > 0 && (
          <PermissionGate module="employees" action="delete">
            <Button variant="danger" onClick={() => setBulkOpen(true)}>
              <Trash2 className="h-4 w-4" />
              Delete selected ({selected.size})
            </Button>
          </PermissionGate>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card p-10 text-center text-slate-400">Loading…</div>
      ) : (
        <Table
          columns={columns}
          data={filtered}
          emptyMessage="No employees yet. Add your first one or import a sheet."
        />
      )}

      <Modal
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Delete employee"
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{' '}
          <span className="font-medium text-slate-800">
            {toDelete?.first_name} {toDelete?.last_name}
          </span>
          ? This action cannot be undone.
        </p>
      </Modal>

      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Delete selected employees"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={bulkDeleting} onClick={confirmBulkDelete}>
              Delete {selected.size}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Permanently delete{' '}
          <span className="font-medium text-slate-800">{selected.size}</span>{' '}
          selected employee{selected.size === 1 ? '' : 's'}? This cannot be undone.
          Linked visits/payroll history will be kept but unlinked.
        </p>
      </Modal>
    </div>
  );
}
