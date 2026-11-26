import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import Table from '../../components/ui/Table';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import PermissionGate from '../../components/PermissionGate';
import PrivateClientList from './PrivateClientList';
import api from '../../api/axios';
import clsx from 'clsx';

const money = (n) =>
  n == null || n === '' ? '—' : `£${Number(n).toFixed(2)}`;

const TABS = [
  { key: 'clients', label: 'Clients' },
  { key: 'private', label: 'Private Clients' },
];

function NormalClientsPanel() {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/clients');
      setClients(data?.data ?? data ?? []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load clients.');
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
      await api.delete(`/clients/${toDelete.client_id}`);
      setToDelete(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete client.');
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return clients;
    const q = search.toLowerCase();
    return clients.filter((c) =>
      [
        c.client_id,
        c.client_first_name,
        c.first_name,
        c.client_last_name,
        c.last_name,
        c.client_short_name,
        c.our_ref,
        c.type_of_care,
        c.bill_to,
        c.email,
        c.email_2,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [clients, search]);

  const columns = useMemo(
    () => [
      { accessorKey: 'client_id', header: 'Client ID' },
      {
        id: 'client_first_name',
        header: 'Client First Name',
        accessorFn: (row) => row.first_name,
        cell: ({ getValue }) => getValue() || '—',
      },
      {
        id: 'client_last_name',
        header: 'Client Second Name',
        accessorFn: (row) => (row.last_name === '-' ? '' : row.last_name),
        cell: ({ getValue }) => getValue() || '—',
      },
      {
        accessorKey: 'client_short_name',
        header: 'Client Short Name',
        cell: ({ getValue }) => getValue() || '—',
      },
      { accessorKey: 'our_ref', header: 'Our Ref', cell: ({ getValue }) => getValue() || '—' },
      { accessorKey: 'type_of_care', header: 'Type of Care', cell: ({ getValue }) => getValue() || '—' },
      {
        accessorKey: 'our_rate',
        header: 'Our Rate',
        cell: ({ getValue }) => money(getValue()),
      },
      { accessorKey: 'bill_to', header: 'Bill To', cell: ({ getValue }) => getValue() || '—' },
      { accessorKey: 'email', header: 'Email', cell: ({ getValue }) => getValue() || '—' },
      { accessorKey: 'email_2', header: 'Email 2', cell: ({ getValue }) => getValue() || '—' },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <PermissionGate module="clients" action="update">
              <button
                onClick={() => navigate(`/clients/${row.original.client_id}/edit`)}
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-primary"
                title="Edit"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </PermissionGate>
            <PermissionGate module="clients" action="delete">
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
    [navigate]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Service users and billing contacts. No client login.</p>
        <PermissionGate module="clients" action="create">
          <Button onClick={() => navigate('/clients/new')}>
            <Plus className="h-4 w-4" />
            Add Client
          </Button>
        </PermissionGate>
      </div>

      <div className="relative w-full sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          placeholder="Search clients..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <Table columns={columns} data={filtered} loading={loading} emptyMessage="No clients yet." />

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete client"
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
          Deactivate{' '}
          <span className="font-medium">
            {toDelete?.client_short_name || toDelete?.display_name || toDelete?.client_id}
          </span>
          ?
        </p>
      </Modal>
    </div>
  );
}

export default function ClientList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = tabParam === 'private' ? 'private' : 'clients';

  function setTab(key) {
    if (key === 'private') setSearchParams({ tab: 'private' });
    else setSearchParams({});
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Clients</h1>
        <p className="text-sm text-slate-500">
          Manage normal clients and private clients separately.
        </p>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={clsx(
              '-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
              activeTab === t.key
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'private' ? <PrivateClientList /> : <NormalClientsPanel />}
    </div>
  );
}
