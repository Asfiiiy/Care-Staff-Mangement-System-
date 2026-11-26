import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import api from '../../api/axios';

const MODULES = [
  'employees',
  'clients',
  'visits',
  'attendance',
  'payroll',
  'invoices',
  'roles',
  'import',
  'page_builder',
  'settings',
];

const ACTIONS = [
  { key: 'can_read', label: 'Read' },
  { key: 'can_create', label: 'Create' },
  { key: 'can_update', label: 'Update' },
  { key: 'can_delete', label: 'Delete' },
];

function emptyMatrix() {
  return MODULES.reduce((acc, m) => {
    acc[m] = { can_read: false, can_create: false, can_update: false, can_delete: false };
    return acc;
  }, {});
}

export default function RoleForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [matrix, setMatrix] = useState(emptyMatrix());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const { data } = await api.get(`/roles/${id}`);
        const role = data?.data ?? data;
        setName(role.name || '');
        setDescription(role.description || '');
        const next = emptyMatrix();
        (role.permissions || []).forEach((p) => {
          if (next[p.module]) {
            next[p.module] = {
              can_read: Boolean(p.can_read),
              can_create: Boolean(p.can_create),
              can_update: Boolean(p.can_update),
              can_delete: Boolean(p.can_delete),
            };
          }
        });
        setMatrix(next);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load role.');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isEdit]);

  function toggle(module, action) {
    setMatrix((prev) => ({
      ...prev,
      [module]: { ...prev[module], [action]: !prev[module][action] },
    }));
  }

  function toggleRow(module, value) {
    setMatrix((prev) => ({
      ...prev,
      [module]: {
        can_read: value,
        can_create: value,
        can_update: value,
        can_delete: value,
      },
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Role name is required.');
      return;
    }
    setSaving(true);
    try {
      let roleId = id;
      if (isEdit) {
        await api.put(`/roles/${id}`, { name, description });
      } else {
        const { data } = await api.post('/roles', { name, description });
        roleId = (data?.data ?? data)?.id;
      }

      const permissions = MODULES.map((module) => ({
        module,
        ...matrix[module],
      }));
      await api.post(`/roles/${roleId}/permissions`, { permissions });

      navigate('/roles');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save role.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="card p-10 text-center text-slate-400">Loading…</div>;
  }

  return (
    <div className="space-y-5">
      <button
        onClick={() => navigate('/roles')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to roles
      </button>

      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">
          {isEdit ? 'Edit Role' : 'New Role'}
        </h1>
        <p className="text-sm text-slate-500">
          Set the role details and toggle permissions per module.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="card space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Role name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. HR Manager"
            />
            <Input
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description"
            />
          </div>
        </div>

        <div className="card overflow-hidden p-0">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-medium text-slate-800">Permissions</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left font-semibold text-slate-600">
                    Module
                  </th>
                  {ACTIONS.map((a) => (
                    <th
                      key={a.key}
                      className="px-4 py-3 text-center font-semibold text-slate-600"
                    >
                      {a.label}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-center font-semibold text-slate-600">
                    All
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODULES.map((module) => {
                  const all = ACTIONS.every((a) => matrix[module][a.key]);
                  return (
                    <tr key={module} className="hover:bg-slate-50">
                      <td className="px-6 py-3 font-medium capitalize text-slate-700">
                        {module.replace('_', ' ')}
                      </td>
                      {ACTIONS.map((a) => (
                        <td key={a.key} className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                            checked={matrix[module][a.key]}
                            onChange={() => toggle(module, a.key)}
                          />
                        </td>
                      ))}
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                          checked={all}
                          onChange={(e) => toggleRow(module, e.target.checked)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate('/roles')}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isEdit ? 'Save changes' : 'Create role'}
          </Button>
        </div>
      </form>
    </div>
  );
}
