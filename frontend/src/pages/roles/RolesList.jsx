import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Lock } from 'lucide-react';
import Table from '../../components/ui/Table';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';

export default function RolesList() {
  const navigate = useNavigate();
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/roles');
      setRoles(data?.data ?? data ?? []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load roles.');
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
      await api.delete(`/roles/${toDelete.id}`);
      setToDelete(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete role.');
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo(
    () => [
      { accessorKey: 'name', header: 'Role' },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ getValue }) => (
          <span className="text-slate-500">{getValue() || '—'}</span>
        ),
      },
      {
        accessorKey: 'is_system',
        header: 'Type',
        cell: ({ getValue }) =>
          getValue() ? (
            <Badge variant="info">System</Badge>
          ) : (
            <Badge>Custom</Badge>
          ),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => {
          const isSystem = row.original.is_system;
          return (
            <div className="flex items-center gap-1">
              <button
                onClick={() => navigate(`/roles/${row.original.id}/edit`)}
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-primary"
                title="Edit"
              >
                <Pencil className="h-4 w-4" />
              </button>
              {isSystem ? (
                <span
                  className="rounded p-1.5 text-slate-300"
                  title="System role cannot be deleted"
                >
                  <Lock className="h-4 w-4" />
                </span>
              ) : (
                <button
                  onClick={() => setToDelete(row.original)}
                  className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [navigate]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">
            Roles &amp; Permissions
          </h1>
          <p className="text-sm text-slate-500">
            Define roles and control what each can access.
          </p>
        </div>
        <PermissionGate module="roles" action="create">
          <Button onClick={() => navigate('/roles/new')}>
            <Plus className="h-4 w-4" />
            Add Role
          </Button>
        </PermissionGate>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card p-10 text-center text-slate-400">Loading…</div>
      ) : (
        <Table columns={columns} data={roles} emptyMessage="No roles defined." />
      )}

      <Modal
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Delete role"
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
          Delete the role{' '}
          <span className="font-medium text-slate-800">{toDelete?.name}</span>?
          Users assigned to it will lose its permissions.
        </p>
      </Modal>
    </div>
  );
}
