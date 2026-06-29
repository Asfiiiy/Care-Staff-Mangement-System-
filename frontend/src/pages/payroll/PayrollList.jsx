import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Plus, Trash2, FileText, Calendar } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';

const money = (n) =>
  `£${Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

const STATUS_VARIANT = { open: 'warning', processed: 'info', paid: 'success' };
const SLIP_VARIANT = { draft: 'default', approved: 'info', paid: 'success' };

export default function PayrollList() {
  const navigate = useNavigate();
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState(null);
  const [payslips, setPayslips] = useState([]);
  const [slipsLoading, setSlipsLoading] = useState(false);

  // Generate form
  const [genOpen, setGenOpen] = useState(false);
  const [form, setForm] = useState({ name: '', start_date: '', end_date: '', employee_id: '' });
  const [generating, setGenerating] = useState(false);
  const [carers, setCarers] = useState([]);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function loadPeriods() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/payroll/periods');
      setPeriods(data?.data ?? data ?? []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load pay periods.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPeriods();
    api
      .get('/employees')
      .then(({ data }) => {
        const emp = data?.data ?? data ?? [];
        setCarers(Array.isArray(emp) ? emp : emp.rows ?? []);
      })
      .catch(() => {});
  }, []);

  async function openPeriod(period) {
    setSelected(period);
    setSlipsLoading(true);
    try {
      const { data } = await api.get('/payroll/payslips', {
        params: { periodId: period.id },
      });
      setPayslips(data?.data ?? data ?? []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load payslips.');
    } finally {
      setSlipsLoading(false);
    }
  }

  async function handleGenerate(e) {
    e.preventDefault();
    // Dates are required only when generating for everyone. For a single carer
    // we fall back to their own rota span on the server.
    if (!form.employee_id && (!form.start_date || !form.end_date)) {
      setError('Pick a carer, or enter start and end dates.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const payload = {
        name: form.name || undefined,
        start_date: form.start_date || undefined,
        end_date: form.end_date || undefined,
        employee_id: form.employee_id || undefined,
      };
      const { data } = await api.post('/payroll/generate', payload);
      setGenOpen(false);
      setForm({ name: '', start_date: '', end_date: '', employee_id: '' });
      await loadPeriods();
      const period = data?.data?.period;
      if (period) openPeriod(period);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate payroll.');
    } finally {
      setGenerating(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api.delete(`/payroll/periods/${deleteTarget.id}`);
      setDeleteTarget(null);
      if (selected?.id === deleteTarget.id) {
        setSelected(null);
        setPayslips([]);
      }
      loadPeriods();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete pay period.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Payroll</h1>
          <p className="text-sm text-slate-500">
            Generate payslips from care visits for a pay period.
          </p>
        </div>
        <PermissionGate module="payroll" action="create">
          <Button onClick={() => setGenOpen(true)}>
            <Plus className="h-4 w-4" />
            Generate payroll
          </Button>
        </PermissionGate>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      {/* Pay periods */}
      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50">
            <tr className="text-left font-semibold text-slate-600">
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3">Dates</th>
              <th className="px-4 py-3 text-right">Payslips</th>
              <th className="px-4 py-3 text-right">Hours</th>
              <th className="px-4 py-3 text-right">Total Net</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : periods.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  No pay periods yet. Generate payroll to create one.
                </td>
              </tr>
            ) : (
              periods.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => openPeriod(p)}
                  className={`cursor-pointer hover:bg-slate-50 ${
                    selected?.id === p.id ? 'bg-primary/5' : ''
                  }`}
                >
                  <td className="px-4 py-3 font-medium text-slate-700">{p.name}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {fmtDate(p.start_date)} – {fmtDate(p.end_date)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">{p.payslip_count}</td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {Number(p.total_hours).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-700">
                    {money(p.total_net)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[p.status] || 'default'}>{p.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <PermissionGate module="payroll" action="delete">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(p);
                        }}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete period"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </PermissionGate>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Payslips for selected period */}
      {selected && (
        <div className="rounded-xl border border-slate-100 bg-white shadow-card">
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
            <Calendar className="h-4 w-4 text-primary" />
            <h2 className="font-semibold text-slate-700">Payslips · {selected.name}</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left font-semibold text-slate-600">
                  <th className="px-4 py-3">Payslip</th>
                  <th className="px-4 py-3">Carer</th>
                  <th className="px-4 py-3 text-right">Hours</th>
                  <th className="px-4 py-3 text-right">Gross</th>
                  <th className="px-4 py-3 text-right">Travel</th>
                  <th className="px-4 py-3 text-right">Net</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slipsLoading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                ) : payslips.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No payslips for this period.
                    </td>
                  </tr>
                ) : (
                  payslips.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-500">{s.payslip_no}</td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {s.employee_name}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {Number(s.total_hours).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {money(s.gross_pay)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {money(s.travel_cost)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {money(s.net_pay)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={SLIP_VARIANT[s.status] || 'default'}>
                          {s.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => navigate(`/payslips/${s.id}`)}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                        >
                          <FileText className="h-4 w-4" /> View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Generate modal */}
      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate payroll"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenOpen(false)}>
              Cancel
            </Button>
            <Button loading={generating} onClick={handleGenerate}>
              Generate
            </Button>
          </>
        }
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Carer <span className="text-slate-400">(optional — leave blank for all)</span>
            </label>
            <select
              value={form.employee_id}
              onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">All carers</option>
              {carers.map((c) => (
                <option key={c.employee_id} value={c.employee_id}>
                  {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()} ({c.employee_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Period name <span className="text-slate-400">(optional)</span>
            </label>
            <Input
              placeholder="e.g. Period 4 - June 2026"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Start date {form.employee_id && <span className="text-slate-400">(optional)</span>}
              </label>
              <Input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                End date {form.employee_id && <span className="text-slate-400">(optional)</span>}
              </label>
              <Input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Pays only for visits marked <strong>completed</strong>. Hours come from each
            visit's start/end times; Gross = hours × rate, travel = hours × £0.20. Pick a
            carer to generate just their slip from their own completed dates (no need to
            enter dates). Re-running replaces matching payslips.
          </p>
        </form>
      </Modal>

      {/* Delete confirm */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete pay period"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete{' '}
          <span className="font-medium text-slate-800">{deleteTarget?.name}</span> and its
          payslips? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
