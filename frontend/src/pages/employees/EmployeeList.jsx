import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Search, CalendarCheck, CalendarX } from 'lucide-react';
import Table from '../../components/ui/Table';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';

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

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/employees');
      setEmployees(data?.data ?? data ?? []);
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
    try {
      await api.delete(`/employees/${toDelete.id}`);
      setToDelete(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete employee.');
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

  async function toggleAttendance(employee) {
    const enabled = !employee.attendance_enabled;
    // optimistic update
    setEmployees((prev) =>
      prev.map((e) =>
        e.employee_id === employee.employee_id
          ? { ...e, attendance_enabled: enabled ? 1 : 0 }
          : e
      )
    );
    try {
      await api.patch(`/employees/${employee.employee_id}/attendance`, { enabled });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update attendance setting.');
      load(); // re-sync on failure
    }
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return employees;
    const q = search.toLowerCase();
    return employees.filter((e) =>
      [e.employee_id, e.first_name, e.last_name, e.email, e.department, e.role]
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
        id: 'name',
        header: 'Name',
        accessorFn: (row) =>
          `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim(),
      },
      { accessorKey: 'email', header: 'Email' },
      { accessorKey: 'department', header: 'Department' },
      { accessorKey: 'role', header: 'Job Role' },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ getValue }) => <StatusBadge active={Boolean(getValue())} />,
      },
      {
        id: 'attendance',
        header: 'Attendance',
        enableSorting: false,
        cell: ({ row }) => {
          const on = Boolean(row.original.attendance_enabled);
          return (
            <PermissionGate
              module="employees"
              action="update"
              fallback={
                <span className={on ? 'text-green-600' : 'text-slate-400'}>
                  {on ? 'Tracked' : '—'}
                </span>
              }
            >
              <button
                onClick={() => toggleAttendance(row.original)}
                className={
                  on
                    ? 'inline-flex items-center gap-1.5 rounded-md border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 hover:bg-green-100'
                    : 'inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50'
                }
                title={on ? 'Remove from attendance' : 'Add to attendance'}
              >
                {on ? (
                  <>
                    <CalendarCheck className="h-3.5 w-3.5" /> Tracked
                  </>
                ) : (
                  <>
                    <CalendarX className="h-3.5 w-3.5" /> Add
                  </>
                )}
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
                onClick={() => navigate(`/employees/${row.original.id}/edit`)}
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-primary"
                title="Edit"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </PermissionGate>
            <PermissionGate module="employees" action="delete">
              <button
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
    [navigate, selected, allSelected]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Employees</h1>
          <p className="text-sm text-slate-500">
            Manage your organisation&apos;s staff records.
          </p>
        </div>
        <PermissionGate module="employees" action="create">
          <Button onClick={() => navigate('/employees/new')}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </PermissionGate>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative max-w-sm flex-1">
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
          emptyMessage="No employees yet. Add your first one."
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
