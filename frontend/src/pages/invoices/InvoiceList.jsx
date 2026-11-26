import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Loader2, Mail, Plus, Settings, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';
import { sortByName } from '../../utils/sortByName';

const money = (n) =>
  `£${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value).slice(0, 10)
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function InvoiceList() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [clients, setClients] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [genOpen, setGenOpen] = useState(false);
  const [form, setForm] = useState({ client_id: '', period_start: '', period_end: '' });
  const [generating, setGenerating] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/invoices');
      setRows(data?.data ?? data ?? []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // Normal invoices: only clients from /clients (never private_clients).
    api
      .get('/clients')
      .then(({ data }) => {
        const list = data?.data ?? data ?? [];
        setClients(
          sortByName(
            (Array.isArray(list) ? list : []).filter(
              (c) => c.client_id && !String(c.client_id).startsWith('PCL-')
            )
          )
        );
      })
      .catch(() => {});
    api.get('/rota-periods').then(({ data }) => setPeriods(data?.data ?? data ?? [])).catch(() => {});
  }, []);

  function applyRotaPeriod(periodId) {
    const p = periods.find((x) => String(x.id) === String(periodId));
    if (!p) return;
    const start = String(p.start_date).slice(0, 10);
    const end = String(p.end_date).slice(0, 10);
    setForm((f) => ({ ...f, period_start: start, period_end: end }));
  }

  async function handleGenerate(e) {
    e.preventDefault();
    if (!form.client_id || !form.period_start || !form.period_end) {
      setError('Select a client and date range.');
      return;
    }
    if (form.period_start > form.period_end) {
      setError('Start date must be on or before end date.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      await api.post('/invoices/generate', {
        client_id: form.client_id,
        period_start: form.period_start,
        period_end: form.period_end,
      });
      setGenOpen(false);
      setForm({ client_id: '', period_start: '', period_end: '' });
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate invoice.');
    } finally {
      setGenerating(false);
    }
  }

  async function sendInvoice(id) {
    setSendingId(id);
    setError('');
    try {
      await api.post(`/invoices/${id}/send`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send invoice email.');
    } finally {
      setSendingId(null);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api.delete(`/invoices/${deleteTarget.id}`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete invoice.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Invoices</h1>
          <p className="text-sm text-slate-500">
            Generate from rota hours × client rate, then email to the client. No client login.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PermissionGate module="invoices" action="update">
            <Button variant="secondary" onClick={() => navigate('/invoice-template')}>
              <Settings className="h-4 w-4" />
              Invoice template
            </Button>
          </PermissionGate>
          <PermissionGate module="invoices" action="create">
            <Button onClick={() => setGenOpen(true)}>
              <Plus className="h-4 w-4" />
              Generate invoice
            </Button>
          </PermissionGate>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50">
            <tr className="text-left font-semibold text-slate-600">
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3 text-right">Hours</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  No invoices yet.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-600">{r.invoice_no}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{r.client_name || r.client_id}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {r.period_name && r.period_name !== `${String(r.period_start).slice(0, 10)} to ${String(r.period_end).slice(0, 10)}`
                      ? r.period_name
                      : `${fmtDate(r.period_start)} – ${fmtDate(r.period_end)}`}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">{Number(r.total_hours).toFixed(2)}</td>
                  <td className="px-4 py-3 text-right font-medium text-slate-700">{money(r.amount)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={r.status === 'sent' ? 'success' : 'default'}>{r.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/invoices/${r.id}`)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      <PermissionGate module="invoices" action="create">
                        <button
                          type="button"
                          onClick={() => sendInvoice(r.id)}
                          disabled={sendingId === r.id}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          {sendingId === r.id ? 'Sending…' : 'Email'}
                        </button>
                      </PermissionGate>
                      <PermissionGate module="invoices" action="delete">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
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

      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate invoice"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button loading={generating} onClick={handleGenerate}>Generate</Button>
          </>
        }
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Client * <span className="font-normal text-slate-400">(normal clients only)</span>
            </label>
            <select
              required
              value={form.client_id}
              onChange={(e) => setForm((f) => ({ ...f, client_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select normal client…</option>
              {clients.map((c) => (
                <option key={c.client_id} value={c.client_id}>
                  {c.client_short_name || c.client_name || c.display_name} ({c.client_id})
                </option>
              ))}
            </select>
            {!clients.length && (
              <p className="mt-1 text-xs text-slate-400">No normal clients found.</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Quick fill from rota period <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) applyRotaPeriod(e.target.value);
                e.target.value = '';
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select period to fill dates…</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({fmtDate(p.start_date)} – {fmtDate(p.end_date)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Period from *</label>
              <input
                type="date"
                required
                value={form.period_start}
                onChange={(e) => setForm((f) => ({ ...f, period_start: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Period to *</label>
              <input
                type="date"
                required
                value={form.period_end}
                onChange={(e) => setForm((f) => ({ ...f, period_end: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Amount = sum of visit Call Time/HR for this client&apos;s Client ID (with matching
            client name on each visit) between the selected dates × the client&apos;s Our Rate.
          </p>
        </form>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete invoice"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">Delete invoice {deleteTarget?.invoice_no}?</p>
      </Modal>
    </div>
  );
}
