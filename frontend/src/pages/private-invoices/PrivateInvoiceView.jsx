import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Loader2, Mail, Printer, Save } from 'lucide-react';
import Button from '../../components/ui/Button';
import PermissionGate from '../../components/PermissionGate';
import InvoiceDocument from '../../components/invoices/InvoiceDocument';
import { fmtDateGb } from '../../components/invoices/invoiceTheme';
import api from '../../api/axios';
import { downloadPdfFromApi } from '../../utils/downloadZip';

export default function PrivateInvoiceView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [form, setForm] = useState({
    invoice_no: '',
    description: '',
    due_date_text: '',
    invoice_date: '',
    total_hours: '',
    our_rate: '',
    amount: '',
  });

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/private-invoices/${id}`);
      const inv = data?.data ?? data;
      setInvoice(inv);
      setForm({
        invoice_no: inv.invoice_no || '',
        description: inv.description || '',
        due_date_text: inv.due_date_text || inv.template?.due_date_text || '',
        invoice_date: inv.invoice_date ? String(inv.invoice_date).slice(0, 10) : '',
        total_hours: inv.total_hours ?? '',
        our_rate: inv.our_rate ?? '',
        amount: inv.amount ?? '',
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load invoice.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function saveEdits() {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.patch(`/private-invoices/${id}`, {
        invoice_no: form.invoice_no,
        description: form.description,
        due_date_text: form.due_date_text,
        invoice_date: form.invoice_date || null,
        total_hours: form.total_hours,
        our_rate: form.our_rate,
        amount: form.amount,
      });
      setInvoice(data?.data ?? data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save invoice.');
    } finally {
      setSaving(false);
    }
  }

  async function sendEmail() {
    setSending(true);
    setError('');
    try {
      await api.post(`/private-invoices/${id}/send`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send invoice email.');
    } finally {
      setSending(false);
    }
  }

  async function downloadPdf() {
    setDownloadingPdf(true);
    setError('');
    try {
      const name =
        invoice?.client?.client_short_name ||
        invoice?.client?.display_name ||
        '';
      await downloadPdfFromApi(
        `/private-invoices/${id}/pdf`,
        name
          ? `Invoice No ${invoice?.invoice_no || id} ${name}.pdf`
          : `Invoice No ${invoice?.invoice_no || id}.pdf`
      );
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to download PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  if (!invoice) {
    return <div className="p-10 text-center text-slate-500">Invoice not found.</div>;
  }

  return (
    <div className="invoice-print-page bg-slate-100 py-8 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 print:hidden">
        <button
          type="button"
          onClick={() => navigate('/private-invoices')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to P Invoices
        </button>
        <div className="flex flex-wrap gap-2">
          <PermissionGate module="invoices" action="update">
            <Button variant="secondary" loading={saving} onClick={saveEdits}>
              <Save className="h-4 w-4" /> Save changes
            </Button>
          </PermissionGate>
          <PermissionGate module="invoices" action="create">
            <Button variant="secondary" loading={sending} onClick={sendEmail}>
              <Mail className="h-4 w-4" /> Email client
            </Button>
          </PermissionGate>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          <Button onClick={downloadPdf} loading={downloadingPdf}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-auto mb-4 max-w-4xl rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700 print:hidden">
          {error}
        </div>
      )}

      <PermissionGate module="invoices" action="update">
        <div className="mx-auto mb-4 max-w-4xl rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card print:hidden">
          <p className="mb-2 text-sm font-semibold text-slate-700">Edit invoice</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Invoice No</label>
              <input
                value={form.invoice_no}
                onChange={(e) => setForm((f) => ({ ...f, invoice_no: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Invoice date</label>
              <input
                type="date"
                value={form.invoice_date}
                onChange={(e) => setForm((f) => ({ ...f, invoice_date: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Hours</label>
              <input
                type="number"
                step="0.01"
                value={form.total_hours}
                onChange={(e) => {
                  const h = e.target.value;
                  setForm((f) => ({
                    ...f,
                    total_hours: h,
                    amount: h && f.our_rate ? (Number(h) * Number(f.our_rate)).toFixed(2) : f.amount,
                  }));
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Our rate</label>
              <input
                type="number"
                step="0.01"
                value={form.our_rate}
                onChange={(e) => {
                  const r = e.target.value;
                  setForm((f) => ({
                    ...f,
                    our_rate: r,
                    amount: r && f.total_hours ? (Number(f.total_hours) * Number(r)).toFixed(2) : f.amount,
                  }));
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="mt-3">
            <label className="mb-1 block text-xs font-medium text-slate-500">Due date text</label>
            <input
              value={form.due_date_text}
              onChange={(e) => setForm((f) => ({ ...f, due_date_text: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="mt-3">
            <label className="mb-1 block text-xs font-medium text-slate-500">Description</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Amount: £{Number(form.amount || invoice.amount || 0).toFixed(2)} · Status: {invoice.status}
            {Number(invoice.email_sent_count) > 0
              ? ` · Emailed ${Number(invoice.email_sent_count)} time${
                  Number(invoice.email_sent_count) === 1 ? '' : 's'
                }`
              : ''}
            {invoice.sent_at ? ` · Last emailed ${fmtDateGb(invoice.sent_at)}` : ''}
            {invoice.sent_to ? ` · Sent to ${invoice.sent_to}` : ''}
          </div>
        </div>
      </PermissionGate>

      <div className="invoice-print-target mx-auto max-w-4xl bg-white px-2 shadow-card print:max-w-none print:px-0 print:shadow-none">
        <InvoiceDocument
          invoice={{ ...invoice, invoice_no: form.invoice_no || invoice.invoice_no }}
          client={invoice.client}
          template={invoice.template}
          description={form.description}
          amount={form.amount || invoice.amount}
          ourRate={form.our_rate || invoice.our_rate}
          invoiceDate={form.invoice_date || invoice.invoice_date}
          dueDateText={form.due_date_text}
        />
      </div>
    </div>
  );
}
