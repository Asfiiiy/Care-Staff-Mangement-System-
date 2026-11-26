import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Eye, Loader2, Mail, Plus, Settings, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';
import { downloadZipFromApi } from '../../utils/downloadZip';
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

function fmtDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value).slice(0, 16)
    : d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

function parseSentTo(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function PrivateInvoiceList() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [privateClients, setPrivateClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [genOpen, setGenOpen] = useState(false);
  const [form, setForm] = useState({
    private_client_id: '',
    period_start: '',
    period_end: '',
  });
  const [generating, setGenerating] = useState(false);
  const [genResult, setGenResult] = useState(null);
  const [sendingId, setSendingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [downloadingZip, setDownloadingZip] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/private-invoices');
      setRows(data?.data ?? data ?? []);
      setSelectedIds(new Set());
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load P Invoices.');
    } finally {
      setLoading(false);
    }
  }

  function toggleRow(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (rows.length && rows.every((r) => selectedIds.has(r.id))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)));
    }
  }

  async function downloadSelected() {
    if (!selectedIds.size) {
      setError('Select at least one invoice to download.');
      return;
    }
    setDownloadingZip(true);
    setError('');
    try {
      await downloadZipFromApi(
        '/private-invoices/download-zip',
        { ids: [...selectedIds] },
        `private_invoices_pdf_${new Date().toISOString().slice(0, 10)}.zip`
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download invoices ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  }

  useEffect(() => {
    load();
    // P Invoices: only private clients from /private-clients (never normal clients).
    api
      .get('/private-clients')
      .then(({ data }) => {
        const list = data?.data ?? data ?? [];
        setPrivateClients(sortByName(Array.isArray(list) ? list : []));
      })
      .catch(() => {});
  }, []);

  async function handleGenerate(e) {
    e.preventDefault();
    if (!form.private_client_id || !form.period_start || !form.period_end) {
      setError('Select a private client (or All) and date range.');
      return;
    }
    if (form.period_start > form.period_end) {
      setError('Start date must be on or before end date.');
      return;
    }
    setGenerating(true);
    setError('');
    setGenResult(null);
    try {
      const isAll = form.private_client_id === '__all__';
      const { data } = await api.post('/private-invoices/generate', {
        period_start: form.period_start,
        period_end: form.period_end,
        ...(isAll
          ? { all: true }
          : { private_client_id: form.private_client_id }),
      });
      const payload = data?.data ?? data;
      if (isAll) {
        setGenResult(payload);
        setForm((f) => ({ ...f, private_client_id: '__all__' }));
        await load();
      } else {
        setGenOpen(false);
        setForm({ private_client_id: '', period_start: '', period_end: '' });
        load();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate P Invoice.');
    } finally {
      setGenerating(false);
    }
  }

  async function sendInvoice(id) {
    setSendingId(id);
    setError('');
    try {
      await api.post(`/private-invoices/${id}/send`);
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
      await api.delete(`/private-invoices/${deleteTarget.id}`);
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
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">P Invoices</h1>
          <p className="text-sm text-slate-500">
            Private clients only. Hours from PC Invoice Data × rate. Description from private client if
            set, otherwise the default visit summary. Same invoice template as normal invoices.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!selectedIds.size || downloadingZip}
            loading={downloadingZip}
            onClick={downloadSelected}
          >
            <Download className="h-4 w-4" />
            Download PDFs ({selectedIds.size})
          </Button>
          <PermissionGate module="invoices" action="update">
            <Button variant="secondary" onClick={() => navigate('/invoice-template')}>
              <Settings className="h-4 w-4" />
              Invoice template
            </Button>
          </PermissionGate>
          <PermissionGate module="invoices" action="create">
            <Button
              onClick={() => {
                setGenResult(null);
                setGenOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Generate P Invoice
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
              <th className="px-4 py-3">
                <input
                  type="checkbox"
                  checked={rows.length > 0 && rows.every((r) => selectedIds.has(r.id))}
                  onChange={toggleAll}
                  aria-label="Select all invoices"
                />
              </th>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Private Client</th>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3 text-right">Hours</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-center whitespace-nowrap">Emails sent</th>
              <th className="px-4 py-3 whitespace-nowrap">Sent to</th>
              <th className="px-4 py-3 whitespace-nowrap">Last emailed</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={11} className="px-4 py-10 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-10 text-center text-slate-400">
                  No P Invoices yet.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const sentTo = parseSentTo(r.sent_to);
                return (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(r.id)}
                      onChange={() => toggleRow(r.id)}
                      aria-label={`Select ${r.invoice_no}`}
                    />
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.invoice_no}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    {r.client_name || r.private_client_id}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {fmtDate(r.period_start)} – {fmtDate(r.period_end)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {Number(r.total_hours).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-700">
                    {money(r.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={r.status === 'sent' ? 'success' : 'default'}>{r.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-center text-slate-700">
                    {Number(r.email_sent_count) > 0 ? Number(r.email_sent_count) : 0}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {sentTo.length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <div className="max-w-[14rem] space-y-0.5">
                        {sentTo.map((addr) => (
                          <p key={addr} className="truncate text-xs" title={addr}>
                            {addr}
                          </p>
                        ))}
                        {sentTo.length > 1 && (
                          <p className="text-[10px] font-medium text-emerald-600">
                            {sentTo.length === 2 ? 'Both emails' : `All ${sentTo.length} emails`}
                          </p>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                    {r.sent_at ? fmtDateTime(r.sent_at) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/private-invoices/${r.id}`)}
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
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={genOpen}
        onClose={() => {
          if (!generating) {
            setGenOpen(false);
            setGenResult(null);
          }
        }}
        title="Generate P Invoice"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={generating}
              onClick={() => {
                setGenOpen(false);
                setGenResult(null);
              }}
            >
              {genResult ? 'Close' : 'Cancel'}
            </Button>
            {!genResult && (
              <Button loading={generating} onClick={handleGenerate}>
                Generate
              </Button>
            )}
          </>
        }
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Private client *{' '}
              <span className="font-normal text-slate-400">(private clients only)</span>
            </label>
            <select
              required
              value={form.private_client_id}
              onChange={(e) => {
                setGenResult(null);
                setForm((f) => ({ ...f, private_client_id: e.target.value }));
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              disabled={generating}
            >
              <option value="">Select private client…</option>
              <option value="__all__">All private clients</option>
              {privateClients.map((c) => (
                <option key={c.private_client_id} value={c.private_client_id}>
                  {c.client_short_name ||
                    `${c.first_name || ''} ${c.last_name === '-' ? '' : c.last_name || ''}`.trim()}{' '}
                  ({c.private_client_id})
                </option>
              ))}
            </select>
            {!privateClients.length && (
              <p className="mt-1 text-xs text-slate-400">
                No private clients yet. Add them under Clients → Private Clients.
              </p>
            )}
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
                disabled={generating}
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
                disabled={generating}
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Uses PC Invoice Data hours × private client Our Rate. Choose{' '}
            <strong>All private clients</strong> to generate invoices for every client with billable
            hours in this date range (blank Actual times are skipped). Description = private client
            Description if filled, otherwise the default visit summary.
          </p>
          {genResult && (
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2.5 text-sm text-slate-700">
              <p className="font-medium text-emerald-800">
                Created {genResult.created_count} invoice
                {genResult.created_count === 1 ? '' : 's'}
                {genResult.skipped_count
                  ? ` · skipped ${genResult.skipped_count} (no billable hours)`
                  : ''}
                {genResult.failed_count ? ` · ${genResult.failed_count} failed` : ''}
              </p>
              {!!genResult.failed?.length && (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-red-700">
                  {genResult.failed.map((f) => (
                    <li key={f.private_client_id}>
                      {f.name}: {f.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete P Invoice"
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
        <p className="text-sm text-slate-600">Delete invoice {deleteTarget?.invoice_no}?</p>
      </Modal>
    </div>
  );
}
